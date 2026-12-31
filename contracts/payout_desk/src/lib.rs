#![no_std]
//! Sells fund shares and pays the money out on another network, in one signature.
//!
//! Circle's CCTP only moves Circle's own USDC, while Ebb's testnet pairs trade a test dollar. So the
//! desk takes test dollars, and burns the same amount of Circle's testnet USDC from its own reserve.
//! Circle then mints it on the other network and pays the gas there.
use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype, symbol_short, token::TokenClient, Address, Bytes,
    BytesN, Env, Map, MuxedAddress, Symbol, TryFromVal, Val, Vec,
};

/// Wait until Stellar has settled the burn. That takes one ledger.
const FINALIZED: u32 = 2_000;
/// Asks Circle to deliver the mint itself: "cctp-forward", padded to 24 bytes, version 0, no more data.
const FORWARD: &[u8; 12] = b"cctp-forward";
const TTL: u32 = 17_280 * 60;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// The desk holds too little of Circle's USDC.
    DeskEmpty = 600,
    /// Not more than its fee.
    BadAmount = 601,
    BadRecipient = 602,
    /// The desk does not pay out on this network.
    BadNetwork = 603,
}

/// Ebb's book. The sale it returns is passed on as it is.
#[contractclient(name = "BookClient")]
pub trait Book {
    #[allow(clippy::too_many_arguments)]
    fn exit(env: Env, seller: Address, fund: Address, shares: i128, min_usdc_out: i128, expires_at: u64, to: MuxedAddress) -> Map<Symbol, Val>;
}

/// Circle's TokenMessengerMinter.
#[contractclient(name = "MessengerClient")]
pub trait Messenger {
    #[allow(clippy::too_many_arguments)]
    fn deposit_for_burn_with_hook(
        env: Env,
        caller: Address,
        amount: i128,
        destination_domain: u32,
        mint_recipient: BytesN<32>,
        burn_token: Address,
        destination_caller: BytesN<32>,
        max_fee: i128,
        min_finality_threshold: u32,
        hook_data: Bytes,
    );
}

#[contracttype]
#[derive(Clone)]
pub struct Config {
    pub book: Address,
    /// The dollar Ebb's pairs trade.
    pub test_usdc: Address,
    pub circle_usdc: Address,
    pub messenger: Address,
    /// Circle's numbers for the networks to pay out on. All of them use addresses of 20 bytes:
    /// on any other network the money would reach nobody.
    pub domains: Vec<u32>,
}

/// Where the money goes, and the most Circle may keep of it for the delivery.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Payout {
    pub domain: u32,
    pub to: BytesN<20>,
    pub max_fee: i128,
}

#[contracttype]
#[derive(Clone, Debug)]
pub struct Paid {
    /// The book's own answer to the sale.
    pub sale: Map<Symbol, Val>,
    pub sent: i128,
}

#[contracttype]
enum Key {
    Config,
}

#[contractevent]
pub struct PaidOut {
    #[topic]
    pub from: Address,
    pub domain: u32,
    pub to: BytesN<20>,
    pub amount: i128,
}

#[contract]
pub struct PayoutDesk;

#[contractimpl]
impl PayoutDesk {
    pub fn __constructor(env: Env, config: Config) {
        env.storage().instance().set(&Key::Config, &config);
    }

    pub fn config(env: Env) -> Config {
        config(&env)
    }

    /// Sells every share now and sends all it paid to another network, or changes nothing.
    /// The terms of the sale are the ones `exit` on the book takes.
    pub fn sell_and_send(
        env: Env,
        seller: Address,
        fund: Address,
        shares: i128,
        min_usdc_out: i128,
        expires_at: u64,
        payout: Payout,
    ) -> Result<Paid, Error> {
        seller.require_auth();
        let book = BookClient::new(&env, &config(&env).book);
        // The buyers' money comes straight here. Through the seller's wallet, the seller would have to sign the exact
        // amount, and that still moves with every second the fund stays closed.
        let desk = env.current_contract_address();
        let sale = book.exit(&seller, &fund, &shares, &min_usdc_out, &expires_at, &MuxedAddress::from(&desk));
        let out = i128::try_from_val(&env, &sale.get_unchecked(symbol_short!("out"))).unwrap();
        let sent = sendable(out);
        if out > sent {
            TokenClient::new(&env, &config(&env).test_usdc).transfer(&desk, &seller, &(out - sent));
        }
        pay_out(&env, seller, sent, payout)?;
        Ok(Paid { sale, sent })
    }

    /// Takes `amount` test dollars and sends as much of Circle's USDC to another network.
    /// Returns what was sent: USDC has only 6 decimals there.
    pub fn send(env: Env, from: Address, amount: i128, payout: Payout) -> Result<i128, Error> {
        from.require_auth();
        let sent = sendable(amount);
        // A transfer of less than nothing would fail with the token's error instead of ours.
        if sent <= 0 {
            return Err(Error::BadAmount);
        }
        TokenClient::new(&env, &config(&env).test_usdc).transfer(&from, &env.current_contract_address(), &sent);
        pay_out(&env, from, sent, payout)?;
        Ok(sent)
    }
}

fn config(env: &Env) -> Config {
    env.storage().instance().get(&Key::Config).unwrap()
}

/// USDC has 7 decimals on Stellar and 6 everywhere else.
fn sendable(amount: i128) -> i128 {
    amount - amount % 10
}

/// Both callers have checked that `from` agrees, and the test dollars are here already.
fn pay_out(env: &Env, from: Address, amount: i128, payout: Payout) -> Result<(), Error> {
    env.storage().instance().extend_ttl(TTL / 2, TTL);
    let Config { circle_usdc, messenger, domains, .. } = config(env);
    let Payout { domain, to, max_fee } = payout;
    if !domains.contains(domain) {
        return Err(Error::BadNetwork);
    }
    if max_fee < 0 || amount <= max_fee {
        return Err(Error::BadAmount);
    }
    if to.to_array() == [0; 20] {
        return Err(Error::BadRecipient);
    }
    let (desk, circle) = (env.current_contract_address(), TokenClient::new(env, &circle_usdc));
    if circle.balance(&desk) < amount {
        return Err(Error::DeskEmpty);
    }

    circle.approve(&desk, &messenger, &amount, &env.ledger().sequence());
    let (mut recipient, mut hook) = ([0; 32], [0; 32]);
    recipient[12..].copy_from_slice(&to.to_array());
    hook[..12].copy_from_slice(FORWARD);
    MessengerClient::new(env, &messenger).deposit_for_burn_with_hook(
        &desk,
        &amount,
        &domain,
        &BytesN::from_array(env, &recipient),
        &circle_usdc,
        &BytesN::from_array(env, &[0; 32]),
        &max_fee,
        &FINALIZED,
        &Bytes::from_array(env, &hook),
    );
    PaidOut { from, domain, to, amount }.publish(env);
    Ok(())
}
