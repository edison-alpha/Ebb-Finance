//! A fund may freeze a wallet or take its shares back at any moment. That stops this wallet and nobody else,
//! because Ebb never holds anything that could be frozen.
use crate::lend::market_in;
use crate::setup::*;
use ebb_types::{Error, UNIT};
use soroban_sdk::token::StellarAssetClient;

const DAY: u64 = 24 * HOUR;

#[test]
fn frozen_buyer_is_passed_over_and_the_sale_still_completes() {
    let w = world();
    let buyers = [(); 3].map(|_| w.person(0, 100));
    let ids = buyers.each_ref().map(|b| w.bid(b, units(100), 0, 0).id);
    let seller = w.person(150, 0);
    w.issuer.set_holder(&buyers[1], &false);

    let sale = w.try_exit(&seller, units(150), 0).unwrap();
    assert_eq!((sale.fills.len(), sale.fills.get_unchecked(0).bid, sale.fills.get_unchecked(1).bid), (2, ids[0], ids[2]));
    assert_eq!(w.holds(&seller), (0, sale.out));
    assert_eq!(buyers.each_ref().map(|b| w.holds(b)), [(units(100), 0), (0, units(100)), (units(50), units(50))]);
    assert_eq!(w.ebb_holds(), (0, 0));
}

#[test]
fn frozen_seller_cannot_sell_and_nothing_moves() {
    let w = world();
    let (seller, buyer) = (w.person(100, 0), w.person(0, 100));
    w.bid(&buyer, units(100), 0, 0);
    w.issuer.set_holder(&seller, &false);
    assert_eq!(w.try_exit(&seller, units(100), 0), Err(Error::NotEligible));
    assert_eq!((w.holds(&seller), w.holds(&buyer), w.ebb_holds()), ((units(100), 0), (0, units(100)), (0, 0)));
}

#[test]
fn clawback_of_a_resting_ask_leaves_everyone_else_whole() {
    let w = world_with(true);
    let (seller, buyer, other) = (w.person(100, 0), w.person(0, 0), w.person(0, 50));
    let ask = w.ask(&seller, units(100)).id;
    StellarAssetClient::new(&w.env, &w.lxf.address).clawback(&seller, &units(100));

    let fund = &w.lxf.address;
    w.issuer.grant(&buyer, &0, &units(100));
    let bids = [w.bid(&buyer, units(100), 0, 0), w.bid(&other, units(50), 0, 0)];
    // A buyer who meets the empty order takes it off the line or passes it over. Either way nobody pays.
    assert!(bids.iter().all(|b| b.shares == 0 && b.usdc == 0));
    let waiting = w.book.book(fund).asks.get_unchecked(0);
    assert_eq!((waiting.ask.id, waiting.usable), (ask, 0));
    assert_eq!(said(w.book.try_cross(fund, &ask, &bids[0].id)), Err(Error::NotFunded));

    w.env.set_auths(&[]);
    assert_eq!(said(w.book.try_prune_ask(fund, &ask)), Ok(()));
    let book = w.book.book(fund);
    assert!(book.asks.is_empty());
    assert_eq!(book.bids.iter().map(|b| b.usable).collect::<std::vec::Vec<_>>(), [units(100), units(50)]);
    assert_eq!((w.holds(&seller), w.holds(&buyer), w.holds(&other)), ((0, 0), (0, units(100)), (0, units(50))));
}

/// Every call that can move something, one after the other. `many.rs` checks the same in random markets.
#[test]
fn ebb_holds_nothing_for_an_issuer_to_freeze() {
    let w = world();
    let fund = &w.lxf.address;
    let nothing = |after: &str| assert_eq!(w.ebb_holds(), (0, 0), "after {after}");
    let (seller, buyer) = (w.person(1_000, 0), w.person(0, 1_000));

    let bid = w.bid(&buyer, units(100), 0, 0).id;
    nothing("place_bid");
    w.quote(units(10));
    w.book.depth(fund, &units(10), &50);
    nothing("quote and depth");
    w.try_exit(&seller, units(40), 0).unwrap();
    nothing("exit");
    w.ask(&seller, units(100));
    nothing("place_ask that sells a part");
    let ask = w.book.book(fund).asks.get_unchecked(0).ask.id;
    w.book.cancel_ask(&seller, fund, &ask);
    nothing("cancel_ask");
    assert_eq!(said(w.book.try_cancel_bid(&buyer, fund, &bid)), Err(Error::NotFound));

    // Two orders that could not meet when they were placed.
    let ask = w.ask(&seller, units(50)).id;
    w.issuer.set_holder(&seller, &false);
    let bid = w.bid(&buyer, units(50), 0, 0).id;
    w.issuer.set_holder(&seller, &true);
    w.book.cross(fund, &ask, &bid);
    nothing("cross");

    let bid = w.bid(&buyer, units(20), 0, 0).id;
    w.issuer.set_holder(&buyer, &false);
    w.book.prune_bid(fund, &bid);
    nothing("prune_bid of a frozen buyer");
    w.issuer.set_holder(&buyer, &true);
    w.ask(&seller, units(20));
    w.at(SATURDAY + 8 * DAY);
    let ask = w.book.book(fund).asks.get_unchecked(0).ask.id;
    w.book.prune_ask(fund, &ask);
    nothing("prune_ask");
}

#[test]
fn liquidation_skips_a_frozen_buyer() {
    let m = market_in(world());
    let w = &m.w;
    let (first, second) = (w.person(0, 1_000), w.person(0, 1_000));
    w.bid(&first, units(1_000), 0, 0);
    w.bid(&second, units(1_000), 0, 0);
    let (owner, loan) = m.borrowed(100, units(90));
    w.issuer.set_holder(&first, &false);
    m.minutes(2);

    let done = m.liquidate(loan).unwrap();
    assert_eq!((done.bad_debt, done.at_nav, done.repaid), (0, units(100), units(90) + units(90) * 2 / 100));
    assert_eq!((w.holds(&first), w.lxf.balance(&second)), ((0, units(1_000)), units(100)));
    assert_eq!(w.usdc.balance(&owner), units(90) + done.to_owner);
    assert_eq!(done.out, units(100) - UNIT / 100);
}
