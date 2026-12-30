#![no_std]
//! Pays a seller out on Base. Circle's CCTP only moves Circle's own USDC, while Ebb's testnet pairs
//! trade a test dollar. So the desk takes test dollars, and burns the same amount of Circle's
//! testnet USDC from its own reserve. Circle then mints it on Base and pays the gas there.
use soroban_sdk::{contract, contractclient, contracterror, contractevent, contractimpl, contracttype, token::TokenClient, Address, Bytes, BytesN, Env};

/// Circle's number for Base.
const BASE: u32 = 6;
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
    /// The dollar Ebb's pairs trade.
    pub test_usdc: Address,
    pub circle_usdc: Address,
    pub messenger: Address,
}

#[contracttype]
enum Key {
    Config,
}

#[contractevent]
pub struct SentToBase {
    #[topic]
    pub from: Address,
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
        env.storage().instance().get(&Key::Config).unwrap()
    }

    /// Takes `amount` test dollars and sends as much of Circle's USDC to `to` on Base. Circle keeps
    /// at most `max_fee` of it for the delivery. Returns what was sent: USDC has only 6 decimals on Base.
    pub fn send(env: Env, from: Address, amount: i128, to: BytesN<20>, max_fee: i128) -> Result<i128, Error> {
        from.require_auth();
        env.storage().instance().extend_ttl(TTL / 2, TTL);
        let Config { test_usdc, circle_usdc, messenger } = Self::config(env.clone());
        let amount = amount - amount % 10;
        if max_fee < 0 || amount <= max_fee {
            return Err(Error::BadAmount);
        }
        if to.to_array() == [0; 20] {
            return Err(Error::BadRecipient);
        }
        let (desk, circle) = (env.current_contract_address(), TokenClient::new(&env, &circle_usdc));
        if circle.balance(&desk) < amount {
            return Err(Error::DeskEmpty);
        }

        TokenClient::new(&env, &test_usdc).transfer(&from, &desk, &amount);
        circle.approve(&desk, &messenger, &amount, &env.ledger().sequence());
        let (mut recipient, mut hook) = ([0; 32], [0; 32]);
        recipient[12..].copy_from_slice(&to.to_array());
        hook[..12].copy_from_slice(FORWARD);
        MessengerClient::new(&env, &messenger).deposit_for_burn_with_hook(
            &desk,
            &amount,
            &BASE,
            &BytesN::from_array(&env, &recipient),
            &circle_usdc,
            &BytesN::from_array(&env, &[0; 32]),
            &max_fee,
            &FINALIZED,
            &Bytes::from_array(&env, &hook),
        );
        SentToBase { from, to, amount }.publish(&env);
        Ok(amount)
    }
}
