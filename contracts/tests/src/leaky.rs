use crate::setup::*;
use ebb_types::{Error, UNIT};
use leaky_fund::{LeakyFund, LeakyFundClient};

#[test]
fn a_sale_that_leaves_something_with_ebb_is_undone() {
    let w = world();
    let token = w.env.register(LeakyFund, ());
    let leaky = LeakyFundClient::new(&w.env, &token);
    w.guard.add_fund(&token, &w.signers(), &WIB_OFFICE);
    w.book.add_fund(&token, &None);
    let mut sigs = soroban_sdk::vec![&w.env];
    for key in &w.keys[..2] {
        sigs.push_back(w.sign_for(&token, key, 1, FRIDAY_CLOSE, UNIT));
    }
    w.guard.submit_nav(&token, &ebb_types::NavReport { seq: 1, as_of: FRIDAY_CLOSE }, &sigs);

    let (seller, buyer) = (w.person(0, 0), w.person(0, 1_000));
    leaky.give(&seller, &units(100));
    let expires = SATURDAY + HOUR;
    w.book.place_bid(&buyer, &token, &units(1_000), &1, &0, &expires, &w.allow(units(1_000)));

    leaky.short(&w.book.address);
    let exit = || said(w.book.try_exit(&seller, &token, &units(100), &0, &(SATURDAY + 60), &plain(&seller)));
    assert_eq!(exit().map(|_| ()), Err(Error::BalanceChanged));
    assert_eq!((leaky.balance(&seller), w.usdc.balance(&seller)), (units(100), 0));

    leaky.short(&buyer);
    assert!(exit().is_ok());
}
