use crate::setup::{units, world, World};
use ebb_types::UNIT;
use payout_desk::{Config, Error, Paid, PaidOut, Payout, PayoutDesk, PayoutDeskClient};
use soroban_sdk::{
    contract, contractimpl, symbol_short,
    testutils::{storage::Instance, Address as _, Events, Ledger, MockAuth, MockAuthInvoke},
    token::{StellarAssetClient, TokenClient},
    vec, Address, Bytes, BytesN, Env, Event, IntoVal, TryFromVal,
};

const ETHEREUM: u32 = 0;
const SOLANA: u32 = 5;
const BASE: u32 = 6;

/// Burns like Circle's contract does, and remembers where the money was meant to go.
#[contract]
struct FakeMessenger;

#[contractimpl]
impl FakeMessenger {
    #[allow(clippy::too_many_arguments)]
    pub fn deposit_for_burn_with_hook(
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
    ) {
        caller.require_auth();
        let (me, token) = (env.current_contract_address(), TokenClient::new(&env, &burn_token));
        token.transfer_from(&me, &caller, &me, &amount);
        token.burn(&me, &amount);
        assert_eq!(destination_caller, BytesN::from_array(&env, &[0; 32]));
        env.storage().instance().set(&symbol_short!("last"), &(destination_domain, mint_recipient, max_fee, min_finality_threshold, hook_data));
    }

    pub fn last(env: Env) -> (u32, BytesN<32>, i128, u32, Bytes) {
        env.storage().instance().get(&symbol_short!("last")).unwrap()
    }
}

struct Desk<'a> {
    w: World<'a>,
    desk: PayoutDeskClient<'a>,
    circle: TokenClient<'a>,
    messenger: FakeMessengerClient<'a>,
    user: Address,
}

/// The desk pays out on Ethereum and Base and holds 30 of Circle's USDC. The user has 100 test dollars.
fn desk<'a>() -> Desk<'a> {
    let w = world();
    let circle = w.env.register_stellar_asset_contract_v2(Address::generate(&w.env)).address();
    let messenger = w.env.register(FakeMessenger, ());
    let config = Config {
        book: w.book.address.clone(),
        test_usdc: w.usdc.address.clone(),
        circle_usdc: circle.clone(),
        messenger: messenger.clone(),
        domains: vec![&w.env, ETHEREUM, BASE],
    };
    let id = w.env.register(PayoutDesk, (config,));
    StellarAssetClient::new(&w.env, &circle).mint(&id, &units(30));
    let user = Address::generate(&w.env);
    w.issuer.grant(&user, &0, &units(100));
    Desk {
        desk: PayoutDeskClient::new(&w.env, &id),
        circle: TokenClient::new(&w.env, &circle),
        messenger: FakeMessengerClient::new(&w.env, &messenger),
        user,
        w,
    }
}

impl Desk<'_> {
    fn payout(&self, domain: u32, max_fee: i128) -> Payout {
        Payout { domain, to: BytesN::from_array(&self.w.env, &[7; 20]), max_fee }
    }

    fn send(&self, amount: i128, payout: &Payout) -> Result<i128, Error> {
        match self.desk.try_send(&self.user, &amount, payout) {
            Ok(sent) => Ok(sent.unwrap()),
            Err(e) => Err(e.unwrap()),
        }
    }

    /// Someone with 20 shares, and a buyer at full price with 100 dollars.
    fn seller(&self) -> Address {
        self.w.bid(&self.w.person(0, 100), units(100), 0, 0);
        self.w.person(20, 0)
    }

    /// Nothing when the contract refuses, whichever contract on the way it was.
    fn sell(&self, seller: &Address, shares: i128, min: i128, payout: &Payout) -> Option<Paid> {
        let expires = self.w.env.ledger().timestamp() + 60;
        self.desk.try_sell_and_send(seller, &self.w.lxf.address, &shares, &min, &expires, payout).ok().map(|paid| paid.unwrap())
    }
}

#[test]
fn takes_test_dollars_and_burns_circles() {
    let d = desk();
    assert_eq!(d.send(units(20), &d.payout(BASE, 1_000_000)), Ok(units(20)));
    assert_eq!((d.w.usdc.balance(&d.user), d.w.usdc.balance(&d.desk.address)), (units(80), units(20)));
    assert_eq!((d.circle.balance(&d.desk.address), d.circle.balance(&d.messenger.address)), (units(10), 0));
    assert_eq!(d.circle.allowance(&d.desk.address, &d.messenger.address), 0);
    let (domain, recipient, fee, finality, hook) = d.messenger.last();
    let mut padded = [0; 32];
    padded[12..].fill(7);
    assert_eq!((domain, recipient, fee, finality), (BASE, BytesN::from_array(&d.w.env, &padded), 1_000_000, 2_000));
    let mut forward = [0; 32];
    forward[..12].copy_from_slice(b"cctp-forward");
    assert_eq!(hook, Bytes::from_array(&d.w.env, &forward));
}

#[test]
fn only_the_owner_can_send() {
    let d = desk();
    d.w.env.set_auths(&[]);
    assert!(d.desk.try_send(&d.user, &units(5), &d.payout(BASE, 0)).is_err());
    assert_eq!(d.circle.balance(&d.desk.address), units(30));
}

#[test]
fn leaves_what_six_decimals_cannot_count() {
    let d = desk();
    assert_eq!(d.send(units(5) + 9, &d.payout(BASE, 0)), Ok(units(5)));
    assert_eq!(d.w.usdc.balance(&d.user), units(95));
}

#[test]
fn refuses_wrong_amounts_and_nobody() {
    let d = desk();
    for (amount, fee) in [(0, 0), (9, 0), (-units(1), 0), (units(1), units(1)), (units(1), -1)] {
        assert_eq!(d.send(amount, &d.payout(BASE, fee)), Err(Error::BadAmount));
    }
    let nobody = Payout { to: BytesN::from_array(&d.w.env, &[0; 20]), ..d.payout(BASE, 0) };
    assert_eq!(d.send(units(1), &nobody), Err(Error::BadRecipient));
}

#[test]
fn one_payout_can_take_the_whole_reserve() {
    let d = desk();
    assert_eq!(d.send(units(30), &d.payout(BASE, 0)), Ok(units(30)));
    assert_eq!(d.circle.balance(&d.desk.address), 0);
}

#[test]
fn an_empty_desk_takes_nothing() {
    let d = desk();
    d.send(units(20), &d.payout(BASE, 0)).unwrap();
    assert_eq!(d.send(units(11), &d.payout(BASE, 0)), Err(Error::DeskEmpty));
    assert_eq!(d.w.usdc.balance(&d.user), units(80));
}

#[test]
fn pays_out_only_on_the_networks_it_lists() {
    let d = desk();
    d.send(units(5), &d.payout(ETHEREUM, 0)).unwrap();
    assert_eq!(d.messenger.last().0, ETHEREUM);
    // An address of 20 bytes belongs to nobody on Solana.
    assert_eq!(d.send(units(5), &d.payout(SOLANA, 0)), Err(Error::BadNetwork));
    assert_eq!(d.w.usdc.balance(&d.user), units(95));
}

#[test]
fn a_sale_ends_on_another_network() {
    let d = desk();
    let seller = d.seller();
    let paid = d.sell(&seller, units(20), units(19), &d.payout(BASE, 1_000_000)).unwrap();
    let fee = units(20) / 10_000;
    assert_eq!(paid.sent, units(20) - fee);
    assert_eq!(paid.sale.len(), 11, "the book's whole answer comes back");
    assert_eq!(d.w.holds(&seller), (0, 0));
    assert_eq!((d.w.ebb_holds(), d.w.usdc.balance(&d.w.treasury)), ((0, 0), fee));
    assert_eq!(d.circle.balance(&d.desk.address), units(30) - paid.sent);
}

/// The seller signs one call. Everything that call does with their money is listed here.
/// No amount of USDC is on the list: a firm's discount moves every second, so what is signed now is not what settles.
#[test]
fn one_signature_covers_the_sale_and_the_payout() {
    let d = desk();
    let firm = d.w.person(0, 50_000);
    d.w.bid(&firm, units(50_000), 1, 300);
    let seller = d.w.person(10_000, 0);
    StellarAssetClient::new(&d.w.env, &d.circle.address).mint(&d.desk.address, &units(10_000));
    let (env, fund, book, desk) = (&d.w.env, &d.w.lxf.address, &d.w.book.address, &d.desk.address);
    let expires = env.ledger().timestamp() + 60;
    let (payout, signed) = (d.payout(BASE, 0), d.w.quote(units(10_000)).out);
    let shares = MockAuthInvoke { contract: fund, fn_name: "transfer", args: (&seller, book, units(10_000)).into_val(env), sub_invokes: &[] };
    let exit = MockAuthInvoke {
        contract: book,
        fn_name: "exit",
        args: (&seller, fund, units(10_000), 0i128, expires, desk).into_val(env),
        sub_invokes: &[shares],
    };
    let all = MockAuthInvoke {
        contract: desk,
        fn_name: "sell_and_send",
        args: (&seller, fund, units(10_000), 0i128, expires, payout.clone()).into_val(env),
        sub_invokes: &[exit],
    };
    env.mock_auths(&[MockAuth { address: &seller, invoke: &all }]);
    d.w.at(expires - 50);
    let paid = d.desk.sell_and_send(&seller, fund, &units(10_000), &0, &expires, &payout);
    let out = i128::try_from_val(env, &paid.sale.get_unchecked(symbol_short!("out"))).unwrap();
    let sent = paid.sent;
    assert!(out > signed, "ten seconds later the wait is shorter, and the discount smaller");
    // What six decimals cannot count goes back to the seller.
    assert_eq!((sent, d.w.usdc.balance(&seller)), (out - out % 10, out % 10));
    assert_eq!(d.w.usdc.balance(desk), sent);
}

#[test]
fn a_payout_that_fails_undoes_the_sale() {
    let d = desk();
    let seller = d.seller();
    for payout in [d.payout(SOLANA, 0), d.payout(BASE, units(20))] {
        assert!(d.sell(&seller, units(20), 0, &payout).is_none());
        assert_eq!(d.w.holds(&seller), (units(20), 0));
    }
    d.send(units(15), &d.payout(BASE, 0)).unwrap();
    assert!(d.sell(&seller, units(20), 0, &d.payout(BASE, 0)).is_none(), "the desk has only 15 left");
    assert_eq!(d.w.holds(&seller), (units(20), 0));
}

#[test]
fn a_sale_that_fails_sends_nothing() {
    let d = desk();
    let seller = d.seller();
    let payout = d.payout(BASE, 0);
    assert!(d.sell(&seller, units(20), units(20) + UNIT, &payout).is_none(), "less than the seller asked for");
    assert!(d.sell(&d.w.person(500, 0), units(500), 0, &payout).is_none(), "more than anyone is bidding for");
    assert_eq!(d.w.holds(&seller), (units(20), 0));
    assert_eq!(d.circle.balance(&d.desk.address), units(30));
}

#[test]
fn nobody_can_sell_and_send_for_someone_else() {
    let d = desk();
    let seller = d.seller();
    d.w.env.set_auths(&[]);
    assert!(d.sell(&seller, units(20), 0, &d.payout(BASE, 0)).is_none());
    assert_eq!(d.w.holds(&seller), (units(20), 0));
}

#[test]
fn says_where_the_money_went() {
    let d = desk();
    let env = &d.w.env;
    d.send(units(5) + 9, &d.payout(BASE, 0)).unwrap();
    let events = env.events().all().filter_by_contract(&d.desk.address).events().to_vec();
    let paid = PaidOut { from: d.user.clone(), domain: BASE, to: BytesN::from_array(env, &[7; 20]), amount: units(5) };
    assert_eq!(events, [paid.to_xdr(env, &d.desk.address)]);
}

/// An unused contract would be archived. It is kept for sixty days after every payout.
#[test]
fn the_desk_is_kept_for_sixty_days() {
    const TTL: u32 = 17_280 * 60;
    let d = desk();
    let env = &d.w.env;
    let ttl = || env.as_contract(&d.desk.address, || env.storage().instance().get_ttl());
    let later = |ledgers: u32| env.ledger().with_mut(|l| l.sequence_number += ledgers);
    d.send(units(1), &d.payout(BASE, 0)).unwrap();
    assert_eq!(ttl(), TTL);
    later(TTL / 2 - 1);
    d.send(units(1), &d.payout(BASE, 0)).unwrap();
    assert_eq!(ttl(), TTL / 2 + 1);
    later(1);
    d.send(units(1), &d.payout(BASE, 0)).unwrap();
    assert_eq!(ttl(), TTL);
}

/// USDC has one decimal less on the other side. The seller keeps what cannot cross.
#[test]
fn a_sale_gives_back_what_six_decimals_cannot_count() {
    let d = desk();
    let seller = d.seller();
    let paid = d.sell(&seller, units(20) - 3, 0, &d.payout(BASE, 0)).unwrap();
    // 199,999,997 less a fee of 19,999.
    assert_eq!((paid.sent, d.w.usdc.balance(&seller)), (199_979_990, 8));
    assert_eq!(d.w.usdc.balance(&d.desk.address), 199_979_990);
}
