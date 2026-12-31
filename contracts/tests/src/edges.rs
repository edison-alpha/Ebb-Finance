//! The exact places where a rule starts and stops. `cargo mutants` found that nobody had checked them.
use crate::funds::more;
use crate::setup::*;
use ebb_book::{CashedIn, Closed, Filled, PlacedEvent, Sold, FEE_DIVISOR, MAX_FILLS, MAX_ORDERS, MAX_PER_OWNER};
use ebb_types::{Error, NavReport, UNIT};
use soroban_sdk::{
    contract, contractimpl, symbol_short,
    testutils::{storage::Instance, storage::Persistent, Events, Ledger},
    token::StellarAssetClient,
    vec, Address, Env, Event,
};

const DAY: u64 = 24 * HOUR;
/// Orders worth less than a cent are dropped. One worth exactly a cent is not.
const CENT: i128 = UNIT / 100;
/// Sixty days of ledgers.
const TTL: u32 = 17_280 * 60;

impl World<'_> {
    /// How many bids and asks are in line.
    fn line(&self) -> (u32, u32) {
        let book = self.book.book(&self.lxf.address);
        (book.bids.len(), book.asks.len())
    }

    /// The wallet is empty while the others place their orders, so nothing meets yet.
    fn away(&self, who: &Address) -> i128 {
        let all = self.lxf.balance(who);
        self.lxf.transfer(who, &self.issuer.address, &all);
        all
    }

    /// An ask and a full-price bid that both stand in line, ready to be crossed.
    fn waiting(&self, shares: i128, usdc: i128) -> (Address, u64, u64) {
        let (seller, buyer) = (self.person(1_000, 0), self.person(0, 1_000));
        let ask = self.ask(&seller, shares).id;
        self.issuer.set_holder(&self.issuer.address, &true);
        self.away(&seller);
        let bid = self.bid(&buyer, usdc, 0, 0);
        assert_eq!(bid.shares, 0);
        self.issuer.grant(&seller, &units(1_000), &0);
        (seller, ask, bid.id)
    }

    fn cross(&self, ask: u64, bid: u64) -> Result<i128, Error> {
        said(self.book.try_cross(&self.lxf.address, &ask, &bid))
    }
}

#[test]
fn a_bid_may_ask_for_the_largest_discount_and_no_more() {
    let w = world();
    let me = w.person(0, 1_000);
    assert_eq!(w.try_bid(&me, units(10), 1_001, 0), Err(Error::BadInput));
    assert_eq!(w.try_bid(&me, units(10), 0, 5_001), Err(Error::BadInput));
    assert!(w.try_bid(&me, units(10), 1_000, 5_000).is_ok());
}

#[test]
fn an_order_may_wait_thirty_days_and_no_longer() {
    let w = world();
    let me = w.person(1_000, 1_000);
    let ask = |shares: i128, until: u64, allow: i128| {
        said(w.book.try_place_ask(&me, &w.lxf.address, &shares, &until, &false, &w.allow(allow))).map(|_| ())
    };
    let (ten, all) = (units(10), units(1_000));
    assert_eq!(ask(ten, SATURDAY + 30 * DAY + 1, all), Err(Error::BadInput));
    assert_eq!(ask(ten, SATURDAY, all), Err(Error::BadInput));
    assert_eq!(ask(ten - 1, SATURDAY + DAY, all), Err(Error::BadInput));
    assert_eq!(ask(ten, SATURDAY + DAY, ten - 1), Err(Error::BadInput));
    assert_eq!(ask(ten, SATURDAY + 30 * DAY, ten), Ok(()));
    assert_eq!(ask(ten, SATURDAY + 1, all), Ok(()));
}

#[test]
fn both_tokens_have_to_be_able_to_arrive() {
    let w = world();
    let me = w.person(1_000, 1_000);
    w.issuer.set_holder(&me, &false);
    assert_eq!(w.try_ask(&me, units(10)).map(|_| ()), Err(Error::NotEligible));
    assert_eq!(w.try_bid(&me, units(10), 0, 0).map(|_| ()), Err(Error::NotEligible));
}

#[test]
fn a_buyer_meets_every_seller_in_line_and_pays_them_all() {
    let w = world();
    let sellers = [30, 20, 10].map(|n| {
        let who = w.person(n, 0);
        w.ask(&who, units(n));
        who
    });
    let got = w.bid(&w.person(0, 100), units(55), 0, 0);
    assert_eq!((got.shares, got.usdc, got.resting, got.id), (units(55), units(55), 0, 0));
    assert_eq!(sellers.map(|s| w.lxf.balance(&s)), [0, 0, units(5)]);
    assert_eq!(w.line(), (0, 1));
}

#[test]
fn a_seller_meets_every_buyer_in_line_and_is_paid_by_all() {
    let w = world();
    let buyers = [30, 20, 10].map(|n| {
        let who = w.person(0, n);
        w.bid(&who, units(n), 0, 0);
        who
    });
    let got = w.ask(&w.person(100, 0), units(55));
    let paid = units(55) - [30, 20, 5].map(|n| units(n) / FEE_DIVISOR).iter().sum::<i128>();
    assert_eq!((got.shares, got.usdc, got.resting, got.id), (units(55), paid, 0, 0));
    assert_eq!(buyers.map(|b| w.usdc.balance(&b)), [0, 0, units(5)]);
    assert_eq!(w.line(), (1, 0));
}

#[test]
fn a_new_order_meets_four_others_at_most() {
    let w = world();
    for _ in 0..=MAX_FILLS {
        w.ask(&w.person(10, 0), units(10));
    }
    let bid = w.bid(&w.person(0, 100), units(100), 0, 0);
    assert_eq!((bid.shares, w.line()), (units(40), (1, 1)));

    let w = world();
    for _ in 0..=MAX_FILLS {
        w.bid(&w.person(0, 10), units(10), 0, 0);
    }
    let ask = w.ask(&w.person(100, 0), units(100));
    assert_eq!((ask.shares, w.line()), (units(40), (1, 1)));
}

/// What stays of an order that was not filled completely: a cent stays in line, less does not.
fn left_in_line(rest: i128, stays: u32) {
    let (some, less) = (units(20), units(20) - rest);
    // The seller waited.
    let w = world();
    w.ask(&w.person(20, 0), some);
    w.bid(&w.person(0, 20), less, 0, 0);
    assert_eq!(w.line(), (0, stays));
    // The buyer waited.
    let w = world();
    w.bid(&w.person(0, 20), some, 0, 0);
    w.ask(&w.person(20, 0), less);
    assert_eq!(w.line(), (stays, 0));
    // The buyer came last, and is what is left.
    let w = world();
    w.ask(&w.person(20, 0), less);
    assert_eq!(w.bid(&w.person(0, 20), some, 0, 0).resting, rest * stays as i128);
    assert_eq!(w.line(), (stays, 0));
    // The seller came last.
    let w = world();
    w.bid(&w.person(0, 20), less, 0, 0);
    assert_eq!(w.ask(&w.person(20, 0), some).resting, rest * stays as i128);
    assert_eq!(w.line(), (0, stays));
    // Somebody sold at once.
    let w = world();
    w.bid(&w.person(0, 20), some, 0, 0);
    w.try_exit(&w.person(20, 0), less, 0).unwrap();
    assert_eq!(w.line(), (stays, 0));
    // Both waited and were crossed.
    let w = world();
    let (_, ask, bid) = w.waiting(some, less);
    w.cross(ask, bid).unwrap();
    assert_eq!(w.line(), (0, stays));
    let w = world();
    let (_, ask, bid) = w.waiting(less, some);
    w.cross(ask, bid).unwrap();
    assert_eq!(w.line(), (stays, 0));
}

#[test]
fn a_cent_stays_in_line() {
    left_in_line(CENT, 1);
}

#[test]
fn less_than_a_cent_does_not() {
    left_in_line(CENT - 1, 0);
}

#[test]
fn an_order_with_a_cent_behind_it_cannot_be_cleared_away() {
    let w = world();
    let (seller, buyer) = (w.person(100, 0), w.person(0, 100));
    let ask = w.ask(&seller, units(100)).id;
    let bid = w.bid(&buyer, units(100), 1, 0).id;
    w.issuer.set_holder(&w.issuer.address, &true);
    w.lxf.transfer(&seller, &w.issuer.address, &(units(100) - CENT));
    w.usdc.transfer(&buyer, &w.issuer.address, &(units(100) - CENT));
    let fund = &w.lxf.address;
    assert_eq!(said(w.book.try_prune_ask(fund, &ask)), Err(Error::StillGood));
    assert_eq!(said(w.book.try_prune_bid(fund, &bid)), Err(Error::StillGood));
    w.lxf.transfer(&seller, &w.issuer.address, &1);
    w.usdc.transfer(&buyer, &w.issuer.address, &1);
    assert_eq!(said(w.book.try_prune_ask(fund, &ask)), Ok(()));
    assert_eq!(said(w.book.try_prune_bid(fund, &bid)), Ok(()));
}

#[test]
fn the_fund_takes_a_cent_and_waits_a_week_for_it() {
    let m = more();
    let (seller, friend) = (m.visitor(), m.visitor());
    let leave = |until: u64| said(m.w.book.try_place_ask(&seller, &m.a.address, &units(500), &until, &true, &m.w.allow(units(500)))).unwrap().id;
    let id = leave(MONDAY);
    m.a.transfer(&seller, &friend, &(m.a.balance(&seller) - CENT));
    // The last second in which the place is still kept.
    m.w.at(MONDAY + 7 * DAY - 1);
    assert_eq!(said(m.w.book.try_prune_ask(&m.a.address, &id)), Err(Error::StillGood));

    let m = more();
    let (seller, friend) = (m.visitor(), m.visitor());
    let leave = |until: u64| said(m.w.book.try_place_ask(&seller, &m.a.address, &units(500), &until, &true, &m.w.allow(units(1_000)))).unwrap().id;
    let (first, second) = (leave(MONDAY), leave(MONDAY));
    m.a.transfer(&seller, &friend, &(m.a.balance(&seller) - 2 * CENT + 1));
    m.w.at(MONDAY);
    m.a.transfer(&seller, &friend, &(CENT - 1));
    let cash = |id: u64| said(m.w.book.try_cash_in(&m.a.address, &id));
    assert_eq!(cash(first), Ok(CENT));
    m.a.transfer(&friend, &seller, &(CENT - 1));
    assert_eq!(cash(second), Err(Error::NotFunded));
}

/// The line would vanish from the ledger if nobody extended it. It is kept for sixty days, and extended again
/// once half of that is over.
#[test]
fn the_line_is_kept_for_sixty_days() {
    let w = world();
    let me = w.person(0, 1_000);
    let (book, key) = (&w.book.address, (symbol_short!("Book"), w.lxf.address.clone()));
    let ttl = || w.env.as_contract(book, || (w.env.storage().persistent().get_ttl(&key), w.env.storage().instance().get_ttl()));
    let later = |ledgers: u32| w.env.ledger().with_mut(|l| l.sequence_number += ledgers);
    w.bid(&me, units(10), 1, 0);
    assert_eq!(ttl(), (TTL, TTL));
    later(TTL / 2 - 1);
    w.bid(&me, units(10), 1, 0);
    assert_eq!(ttl(), (TTL / 2 + 1, TTL / 2 + 1));
    later(1);
    w.bid(&me, units(10), 1, 0);
    assert_eq!(ttl(), (TTL, TTL));
}

#[test]
fn a_quote_is_good_to_its_last_second() {
    let w = world();
    w.bid(&w.person(0, 100), units(100), 0, 0);
    let seller = w.person(100, 0);
    let exit = |until: u64, min: i128| said(w.book.try_exit(&seller, &w.lxf.address, &units(10), &min, &until, &plain(&seller))).map(|_| ());
    assert_eq!(exit(SATURDAY, 0), Ok(()));
    assert_eq!(exit(SATURDAY + 60, 0), Ok(()));
    assert_eq!(exit(SATURDAY + 60, -1), Err(Error::BadInput));
}

#[test]
fn orders_are_numbered_one_after_another() {
    let w = world();
    let me = w.person(1_000, 1_000);
    assert_eq!([w.bid(&me, units(10), 1, 0).id, w.ask(&me, units(10)).id, w.bid(&me, units(10), 2, 0).id], [1, 2, 3]);
}

#[test]
fn only_the_order_that_was_named_is_touched() {
    let w = world();
    let (me, fund) = (w.person(1_000, 1_000), &w.lxf.address);
    let bids = [1, 2, 3].map(|n| w.bid(&me, units(10), n, 0).id);
    let asks = [1, 2, 3].map(|_| w.ask(&me, units(10)).id);
    w.book.cancel_bid(&me, fund, &bids[1]);
    w.book.cancel_ask(&me, fund, &asks[2]);
    let book = w.book.book(fund);
    assert_eq!(book.bids.iter().map(|b| b.bid.id).collect::<std::vec::Vec<_>>(), [bids[0], bids[2]]);
    assert_eq!(book.asks.iter().map(|a| a.ask.id).collect::<std::vec::Vec<_>>(), [asks[0], asks[1]]);
    assert_eq!(said(w.book.try_cancel_bid(&me, fund, &bids[1])), Err(Error::NotFound));
    assert_eq!(said(w.book.try_cancel_ask(&me, fund, &asks[2])), Err(Error::NotFound));
    assert_eq!(said(w.book.try_prune_bid(fund, &99)), Err(Error::NotFound));
    assert_eq!(said(w.book.try_prune_ask(fund, &99)), Err(Error::NotFound));
    assert_eq!(w.cross(asks[0], 99), Err(Error::NotFound));
}

/// Whoever comes next sweeps out the orders that ended. The others keep their place and their order.
#[test]
fn a_new_order_clears_away_the_ended_ones() {
    let w = world();
    let (a, b) = (w.person(1_000, 1_000), w.person(1_000, 1_000));
    let fund = &w.lxf.address;
    let bid = |who: &Address, hours: u64| w.book.place_bid(who, fund, &units(10), &1, &0, &(SATURDAY + hours * HOUR), &w.allow(units(100))).id;
    let ask = |who: &Address, hours: u64| w.book.place_ask(who, fund, &units(10), &(SATURDAY + hours * HOUR), &false, &w.allow(units(100))).id;
    let (stays, _, _) = (bid(&a, 9), bid(&a, 1), bid(&a, 1));
    let (keeps, _, _) = (ask(&a, 9), ask(&a, 1), ask(&a, 1));
    w.at(SATURDAY + HOUR - 1);
    let (early_bid, early_ask) = (bid(&b, 9), ask(&b, 9));
    assert_eq!(w.line(), (4, 4), "nothing has ended yet");
    w.at(SATURDAY + HOUR);
    let (new_bid, new_ask) = (bid(&b, 9), ask(&b, 9));
    let book = w.book.book(fund);
    assert_eq!(book.bids.iter().map(|o| o.bid.id).collect::<std::vec::Vec<_>>(), [stays, early_bid, new_bid]);
    assert_eq!(book.asks.iter().map(|o| o.ask.id).collect::<std::vec::Vec<_>>(), [keeps, early_ask, new_ask]);
}

#[test]
fn the_line_of_sellers_has_an_end_too() {
    let w = world();
    let me = w.person(1_000, 0);
    for _ in 0..MAX_PER_OWNER {
        w.ask(&me, units(10));
    }
    assert_eq!(w.try_ask(&me, units(10)).map(|_| ()), Err(Error::TooManyOrders));
    for _ in MAX_PER_OWNER..MAX_ORDERS {
        w.ask(&w.person(10, 0), units(10));
    }
    assert_eq!(w.try_ask(&w.person(10, 0), units(10)).map(|_| ()), Err(Error::BookFull));
    assert_eq!(w.line(), (0, MAX_ORDERS));
}

/// A fund that is open to everybody but us.
#[contract]
pub struct ClosedDoor;

#[contractimpl]
impl ClosedDoor {
    pub fn redeem(_env: Env, _holder: Address, _fund: Address, _shares: i128) -> Result<i128, Error> {
        Err(Error::NotEligible)
    }
}

#[test]
fn the_reason_a_fund_gives_is_passed_on() {
    let w = world();
    let fund = w.env.register_stellar_asset_contract_v2(w.issuer.address.clone()).address();
    w.guard.add_fund(&fund, &w.signers(), &WIB_OFFICE);
    w.book.add_fund(&fund, &Some(w.env.register(ClosedDoor, ())));
    let sigs = vec![&w.env, w.sign_for(&fund, &w.keys[0], 1, FRIDAY_CLOSE, UNIT), w.sign_for(&fund, &w.keys[1], 1, FRIDAY_CLOSE, UNIT)];
    w.guard.submit_nav(&fund, &NavReport { seq: 1, as_of: FRIDAY_CLOSE }, &sigs);
    let seller = w.person(0, 0);
    StellarAssetClient::new(&w.env, &fund).mint(&seller, &units(100));
    let id = w.book.place_ask(&seller, &fund, &units(100), &MONDAY, &true, &w.allow(units(100))).id;
    w.at(MONDAY);
    assert_eq!(said(w.book.try_cash_in(&fund, &id)), Err(Error::NotEligible));
}

#[test]
fn money_sent_to_ebb_by_mistake_is_not_paid_to_a_seller() {
    let m = more();
    let seller = m.visitor();
    let id = m.w.book.place_ask(&seller, &m.a.address, &units(500), &MONDAY, &true, &m.w.allow(units(500))).id;
    m.w.issuer.grant(&m.w.book.address, &0, &units(700));
    m.w.at(MONDAY);
    assert_eq!(said(m.w.book.try_cash_in(&m.a.address, &id)), Ok(units(500)));
    assert_eq!(m.w.usdc.balance(&m.w.book.address), units(700));
}

/// The app's history is made of these. One that is missing or wrong would show a sale that never was.
#[test]
fn every_step_leaves_its_event() {
    let w = world();
    let (seller, buyer) = (w.person(1_000, 0), w.person(0, 1_000));
    let fund = w.lxf.address.clone();
    let book = &w.book.address;
    let said = || w.env.events().all().filter_by_contract(book).events().to_vec();
    let fee = units(100) / FEE_DIVISOR;
    let filled = |bid: u64| Filled { fund: fund.clone(), buyer: buyer.clone(), bid, seller: seller.clone(), shares: units(100), usdc: units(100), discount: 0 };
    let sold = |id: u64| Sold { fund: fund.clone(), seller: seller.clone(), id, shares: units(100), gross: units(100), fee, usdc: units(100) - fee };
    let closed = |owner: &Address, id: u64| Closed { fund: fund.clone(), owner: owner.clone(), id };

    let until = SATURDAY + 7 * DAY;
    let bid = w.bid(&buyer, units(100), 0, 0).id;
    let placed = PlacedEvent { fund: fund.clone(), owner: buyer.clone(), id: bid, buy: true, amount: units(100), base_bps: 0, rate_bps: 0, expires_at: until };
    assert_eq!(said(), [placed.to_xdr(&w.env, book)]);
    // Sold at once: the order is used up, then the sale and who bought.
    let sale = w.try_exit(&seller, units(100), 0).unwrap().id;
    let events = said();
    for e in [closed(&buyer, bid).to_xdr(&w.env, book), sold(sale).to_xdr(&w.env, book), filled(bid).to_xdr(&w.env, book)] {
        assert!(events.contains(&e), "{e:?} is missing");
    }
    assert_eq!(events.len(), 3);
    // Two orders that meet.
    let ask = w.ask(&seller, units(100)).id;
    let placed = PlacedEvent { fund: fund.clone(), owner: seller.clone(), id: ask, buy: false, amount: units(100), base_bps: 0, rate_bps: 0, expires_at: until };
    assert_eq!(said(), [placed.to_xdr(&w.env, book)]);
    let bid = w.bid(&buyer, units(100), 0, 0);
    let events = said();
    assert_eq!((bid.shares, events.len()), (units(100), 5));
    for e in [closed(&seller, ask).to_xdr(&w.env, book), closed(&buyer, ask + 1).to_xdr(&w.env, book), sold(ask + 2).to_xdr(&w.env, book), filled(ask + 1).to_xdr(&w.env, book)] {
        assert!(events.contains(&e), "{e:?} is missing");
    }
}

#[test]
fn a_payment_by_the_fund_leaves_its_event() {
    let m = more();
    let (seller, fund, book) = (m.visitor(), m.a.address.clone(), &m.w.book.address);
    let id = m.w.book.place_ask(&seller, &fund, &units(500), &MONDAY, &true, &m.w.allow(units(500))).id;
    m.w.at(MONDAY);
    m.w.book.cash_in(&fund, &id);
    let events = m.w.env.events().all().filter_by_contract(book).events().to_vec();
    let paid = CashedIn { fund: fund.clone(), owner: seller.clone(), id, shares: units(500), usdc: units(500) };
    assert_eq!(events, [paid.to_xdr(&m.w.env, book), Closed { fund, owner: seller, id }.to_xdr(&m.w.env, book)]);
}
