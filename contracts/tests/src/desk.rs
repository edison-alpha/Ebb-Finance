use crate::setup::{units, world, World};
use payout_desk::{Config, Error, PayoutDesk, PayoutDeskClient};
use soroban_sdk::{
    contract, contractimpl, symbol_short,
    testutils::Address as _,
    token::{StellarAssetClient, TokenClient},
    Address, Bytes, BytesN, Env,
};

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
    to: BytesN<20>,
}

/// The desk holds 30 of Circle's USDC, the user 100 test dollars.
fn desk<'a>() -> Desk<'a> {
    let w = world();
    let circle = w.env.register_stellar_asset_contract_v2(Address::generate(&w.env)).address();
    let messenger = w.env.register(FakeMessenger, ());
    let config = Config { test_usdc: w.usdc.address.clone(), circle_usdc: circle.clone(), messenger: messenger.clone() };
    let id = w.env.register(PayoutDesk, (config,));
    StellarAssetClient::new(&w.env, &circle).mint(&id, &units(30));
    let user = Address::generate(&w.env);
    w.issuer.grant(&user, &0, &units(100));
    Desk {
        desk: PayoutDeskClient::new(&w.env, &id),
        circle: TokenClient::new(&w.env, &circle),
        messenger: FakeMessengerClient::new(&w.env, &messenger),
        to: BytesN::from_array(&w.env, &[7; 20]),
        user,
        w,
    }
}

#[test]
fn takes_test_dollars_and_burns_circles() {
    let d = desk();
    assert_eq!(d.desk.send(&d.user, &units(20), &d.to, &1_000_000), units(20));
    assert_eq!((d.w.usdc.balance(&d.user), d.w.usdc.balance(&d.desk.address)), (units(80), units(20)));
    assert_eq!((d.circle.balance(&d.desk.address), d.circle.balance(&d.messenger.address)), (units(10), 0));
    assert_eq!(d.circle.allowance(&d.desk.address, &d.messenger.address), 0);
    let (domain, recipient, fee, finality, hook) = d.messenger.last();
    let mut padded = [0; 32];
    padded[12..].fill(7);
    assert_eq!((domain, recipient, fee, finality), (6, BytesN::from_array(&d.w.env, &padded), 1_000_000, 2_000));
    let mut forward = [0; 32];
    forward[..12].copy_from_slice(b"cctp-forward");
    assert_eq!(hook, Bytes::from_array(&d.w.env, &forward));
}

#[test]
fn only_the_owner_can_send() {
    let d = desk();
    d.w.env.set_auths(&[]);
    assert!(d.desk.try_send(&d.user, &units(5), &d.to, &0).is_err());
    assert_eq!(d.circle.balance(&d.desk.address), units(30));
}

#[test]
fn leaves_what_base_cannot_count() {
    let d = desk();
    assert_eq!(d.desk.send(&d.user, &(units(5) + 9), &d.to, &0), units(5));
    assert_eq!(d.w.usdc.balance(&d.user), units(95));
}

#[test]
fn refuses_wrong_amounts_and_nobody() {
    let d = desk();
    for (amount, fee) in [(0, 0), (9, 0), (-units(1), 0), (units(1), units(1)), (units(1), -1)] {
        assert_eq!(d.desk.try_send(&d.user, &amount, &d.to, &fee), Err(Ok(Error::BadAmount)));
    }
    let nobody = BytesN::from_array(&d.w.env, &[0; 20]);
    assert_eq!(d.desk.try_send(&d.user, &units(1), &nobody, &0), Err(Ok(Error::BadRecipient)));
}

#[test]
fn one_payout_can_take_the_whole_reserve() {
    let d = desk();
    assert_eq!(d.desk.send(&d.user, &units(30), &d.to, &0), units(30));
    assert_eq!(d.circle.balance(&d.desk.address), 0);
}

#[test]
fn an_empty_desk_takes_nothing() {
    let d = desk();
    d.desk.send(&d.user, &units(20), &d.to, &0);
    assert_eq!(d.desk.try_send(&d.user, &units(11), &d.to, &0), Err(Ok(Error::DeskEmpty)));
    assert_eq!(d.w.usdc.balance(&d.user), units(80));
}
