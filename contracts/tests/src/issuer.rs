use crate::setup::*;
use ebb_types::{Error, UNIT};
use mock_issuer::{START_SHARES, START_USDC};
use soroban_sdk::{testutils::Address as _, Address};

#[test]
fn one_call_opens_an_account_and_fills_it_up_again() {
    let w = world();
    let me = Address::generate(&w.env);
    w.issuer.open_account(&me);
    assert_eq!(w.holds(&me), (START_SHARES, START_USDC));
    w.lxf.transfer(&me, &w.person(0, 0), &units(1_000));
    w.issuer.open_account(&me);
    assert_eq!(w.holds(&me), (START_SHARES, START_USDC));
}

#[test]
fn buyers_cash_in_at_the_full_price() {
    let w = world();
    let me = w.person(1_000, 0);
    w.publish(2, SATURDAY, UNIT * 101 / 100);
    assert_eq!(w.issuer.redeem(&me, &units(1_000)), units(1_010));
    assert_eq!(w.holds(&me), (0, units(1_010)));
    assert_eq!(said(w.issuer.try_redeem(&me, &0)), Err(Error::BadInput));
}
