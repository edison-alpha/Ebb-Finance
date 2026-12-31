use crate::setup::*;
use ebb_book::{discount, FEE_DIVISOR, MAX_ORDERS};
use ebb_types::{Error, ONE, UNIT};
use soroban_sdk::{testutils::Address as _, token::StellarAssetClient, Address};

const RICH: i128 = 1_000_000;

/// To the nearest cent.
fn cents(amount: i128) -> i128 {
    (amount + UNIT / 200) / (UNIT / 100)
}

/// A waiting investor and two trading firms, sized so they take 300k, 400k and 300k shares.
fn three_buyers(w: &World) -> [Address; 3] {
    let wait = w.guard.payout_wait(&w.lxf.address);
    let size = |shares: i128, base, rate| units(shares) - units(shares) * discount(base, rate, wait) / ONE;
    [(300_000, 0, 0), (400_000, 1, 300), (300_000, 3, 500)].map(|(shares, base, rate)| {
        let who = w.person(0, RICH);
        w.bid(&who, size(shares, base, rate), base, rate);
        who
    })
}

#[test]
fn a_million_sold_on_saturday_costs_what_we_say() {
    let w = world();
    let buyers = three_buyers(&w);
    let seller = w.person(RICH, 0);
    let q = w.try_exit(&seller, units(RICH), 0).unwrap();
    // 999,526.51 USDC, and 3.71 and 7.51 basis points for the two trading firms.
    assert_eq!(cents(q.out), 99_952_651);
    assert_eq!(q.crossed, units(300_000));
    assert_eq!(q.fee, units(100));
    let bps = |i: u32| (q.fills.get_unchecked(i).discount + ONE / 2_000_000) * 1_000_000 / ONE;
    assert_eq!([bps(0), bps(1), bps(2)], [0, 371, 751]);
    assert_eq!(w.holds(&seller), (0, q.out));
    assert_eq!(w.lxf.balance(&buyers[0]), units(300_000));
    assert_eq!(w.usdc.balance(&w.treasury), units(100));
    assert_eq!(w.ebb_holds(), (0, 0));
}

#[test]
fn a_million_sold_on_monday_costs_what_we_say() {
    let w = world();
    w.at(MONDAY);
    three_buyers(&w);
    let q = w.quote(units(RICH));
    assert_eq!(cents(q.out), 99_969_295);
}

#[test]
fn a_quote_is_what_the_sale_pays() {
    let w = world();
    three_buyers(&w);
    let seller = w.person(500_000, 0);
    let q = w.quote(units(412_345));
    let sale = w.try_exit(&seller, units(412_345), q.out).unwrap();
    assert_eq!((sale.out, sale.fee, sale.fills), (q.out, q.fee, q.fills));
}

#[test]
fn ebb_keeps_nothing_even_when_tokens_were_sent_to_it() {
    let w = world();
    three_buyers(&w);
    let stranger = w.person(777, 888);
    w.lxf.transfer(&stranger, &w.book.address, &units(777));
    w.usdc.transfer(&stranger, &w.book.address, &units(888));
    let before = w.ebb_holds();
    let seller = w.person(5_000, 0);
    w.try_exit(&seller, units(5_000), 0).unwrap();
    assert_eq!(w.ebb_holds(), before);
}

#[test]
fn never_pays_below_the_minimum() {
    let w = world();
    three_buyers(&w);
    let seller = w.person(10_000, 0);
    let out = w.quote(units(10_000)).out;
    assert_eq!(w.try_exit(&seller, units(10_000), out + 1), Err(Error::Slippage));
    assert_eq!(w.holds(&seller), (units(10_000), 0));
    assert!(w.try_exit(&seller, units(10_000), out).is_ok());
}

#[test]
fn a_buyer_never_pays_above_the_bid_or_its_size() {
    let w = world();
    let buyer = w.person(0, RICH);
    w.bid(&buyer, units(40_000), 1, 300);
    let seller = w.person(RICH, 0);
    let q = w.try_exit(&seller, units(30_000), 0).unwrap();
    let f = q.fills.get_unchecked(0);
    assert!(f.usdc * ONE <= f.shares * (ONE - discount(1, 300, q.wait)));
    assert_eq!(w.try_exit(&seller, units(20_000), 0), Err(Error::NoLiquidity));
    assert!(units(RICH) - w.usdc.balance(&buyer) <= units(40_000));
}

#[test]
fn one_failed_transfer_undoes_everything() {
    let w = world();
    let buyers = three_buyers(&w);
    let seller = w.person(10_000, 0);
    // The payout goes to an account the dollar's issuer froze.
    let frozen = Address::generate(&w.env);
    w.env.as_contract(&w.issuer.address, || {
        StellarAssetClient::new(&w.env, &w.usdc.address).set_authorized(&frozen, &false)
    });
    let before: std::vec::Vec<_> = buyers.iter().chain([&seller]).map(|p| w.holds(p)).collect();
    let line = w.book.book(&w.lxf.address);
    let expires = SATURDAY + 60;
    assert!(w.book.try_exit(&seller, &w.lxf.address, &units(10_000), &0, &expires, &plain(&frozen)).is_err());
    let after: std::vec::Vec<_> = buyers.iter().chain([&seller]).map(|p| w.holds(p)).collect();
    assert_eq!(before, after);
    assert_eq!(line, w.book.book(&w.lxf.address));
}

#[test]
fn the_cheapest_bid_goes_first() {
    let w = world();
    let (dear, cheap, nav) = (w.person(0, RICH), w.person(0, RICH), w.person(0, RICH));
    w.bid(&dear, units(1_000), 5, 500);
    w.bid(&cheap, units(1_000), 1, 0);
    w.bid(&nav, units(1_000), 0, 0);
    let q = w.quote(units(2_500));
    let order: std::vec::Vec<_> = q.fills.iter().map(|f| f.buyer).collect();
    assert_eq!(order, [nav, cheap, dear]);
}

#[test]
fn equal_bids_keep_their_place() {
    let w = world();
    let people: std::vec::Vec<_> = (0..3).map(|_| w.person(0, RICH)).collect();
    for p in &people {
        w.bid(p, units(100), 0, 0);
    }
    let order: std::vec::Vec<_> = w.quote(units(300)).fills.iter().map(|f| f.buyer).collect();
    assert_eq!(order, people);
}

#[test]
fn a_bid_without_money_is_passed_over() {
    let w = world();
    let (gone, stays) = (w.person(0, 1_000), w.person(0, 1_000));
    w.bid(&gone, units(1_000), 0, 0);
    w.bid(&stays, units(1_000), 1, 0);
    w.usdc.transfer(&gone, &w.treasury, &units(1_000));
    let seller = w.person(500, 0);
    let q = w.try_exit(&seller, units(500), 0).unwrap();
    assert_eq!(q.fills.len(), 1);
    assert_eq!(q.fills.get_unchecked(0).buyer, stays);
}

#[test]
fn a_buyer_the_fund_dropped_is_passed_over() {
    let w = world();
    let (dropped, stays) = (w.person(0, 1_000), w.person(0, 1_000));
    w.bid(&dropped, units(1_000), 0, 0);
    w.bid(&stays, units(1_000), 1, 0);
    w.issuer.set_holder(&dropped, &false);
    assert_eq!(w.quote(units(500)).fills.get_unchecked(0).buyer, stays);
}

#[test]
fn sellers_skip_their_own_bids() {
    let w = world();
    let me = w.person(1_000, 1_000);
    w.bid(&me, units(1_000), 0, 0);
    assert_eq!(w.try_exit(&me, units(500), 0), Err(Error::NoLiquidity));
    assert_eq!(w.book.quote(&w.lxf.address, &units(500), &Some(me)).short, units(500));
    assert_eq!(w.quote(units(500)).short, 0);
}

#[test]
fn a_sale_reaches_four_buyers_at_most() {
    let w = world();
    for _ in 0..5 {
        w.bid(&w.person(0, 100), units(100), 0, 0);
    }
    let q = w.quote(units(500));
    assert_eq!((q.fills.len(), q.short), (4, units(100)));
}

#[test]
fn waiting_sellers_meet_waiting_buyers() {
    let w = world();
    let buyer = w.person(0, 6_000);
    w.bid(&buyer, units(6_000), 0, 0);
    let seller = w.person(10_000, 0);
    let placed = w.ask(&seller, units(10_000));
    // "6,000 BENJI sells now, the rest waits."
    assert_eq!(placed.shares, units(6_000));
    assert_eq!(placed.resting, units(4_000));
    assert_eq!(placed.usdc, units(6_000) - units(6_000) / FEE_DIVISOR);
    assert_eq!(w.holds(&seller), (units(4_000), placed.usdc));

    // The rest goes to whoever buys at the full price next.
    let next = w.person(0, 5_000);
    let bought = w.bid(&next, units(5_000), 0, 0);
    assert_eq!((bought.shares, bought.resting), (units(4_000), units(1_000)));
    assert_eq!(w.lxf.balance(&seller), 0);
    let line = w.book.book(&w.lxf.address);
    assert_eq!((line.bids.len(), line.asks.len()), (1, 0));
    assert_eq!(w.ebb_holds(), (0, 0));
}

#[test]
fn a_discount_bid_never_meets_a_waiting_seller() {
    let w = world();
    let (seller, firm) = (w.person(1_000, 0), w.person(0, 1_000));
    let ask = w.ask(&seller, units(1_000));
    let bid = w.bid(&firm, units(1_000), 1, 0);
    assert_eq!((bid.shares, bid.resting), (0, units(1_000)));
    assert_eq!(said(w.book.try_cross(&w.lxf.address, &ask.id, &bid.id)), Err(Error::NotAtNav));
}

#[test]
fn cross_settles_at_the_full_price() {
    let w = world();
    let (seller, buyer) = (w.person(1_000, 0), w.person(0, 1_000));
    let ask = w.ask(&seller, units(1_000));
    // The seller's shares are away while the buyer arrives, then come back.
    let elsewhere = w.person(0, 0);
    w.lxf.transfer(&seller, &elsewhere, &units(1_000));
    let bid = w.bid(&buyer, units(400), 0, 0);
    assert_eq!(bid.shares, 0);
    assert_eq!(said(w.book.try_cross(&w.lxf.address, &ask.id, &bid.id)), Err(Error::NotFunded));
    w.lxf.transfer(&elsewhere, &seller, &units(1_000));
    w.publish(2, FRIDAY_CLOSE, UNIT * 101 / 100);
    let got = w.book.cross(&w.lxf.address, &ask.id, &bid.id);
    let shares = w.lxf.balance(&buyer);
    assert_eq!(shares, units(400) * 100 / 101);
    assert!(got <= units(400) && got > units(400) - units(1));
    assert_eq!(w.usdc.balance(&seller), got);
    assert_eq!(w.ebb_holds(), (0, 0));
}

#[test]
fn return_ticket_buys_back_from_the_next_seller() {
    let w = world();
    let firm = w.person(0, RICH);
    w.bid(&firm, units(50_000), 1, 300);
    let me = w.person(10_000, 0);
    let got = w.try_exit(&me, units(10_000), 0).unwrap().out;
    w.bid(&me, got, 0, 0);
    w.ask(&w.person(20_000, 0), units(20_000));
    assert_eq!(w.lxf.balance(&me), got);
}

#[test]
fn cancel_is_for_the_owner() {
    let w = world();
    let (me, other) = (w.person(1_000, 1_000), w.person(0, 0));
    let bid = w.bid(&me, units(100), 1, 0).id;
    let ask = w.ask(&me, units(100)).id;
    assert_eq!(said(w.book.try_cancel_bid(&other, &w.lxf.address, &bid)), Err(Error::NotFound));
    assert_eq!(said(w.book.try_cancel_ask(&other, &w.lxf.address, &ask)), Err(Error::NotFound));
    w.book.cancel_bid(&me, &w.lxf.address, &bid);
    w.book.cancel_ask(&me, &w.lxf.address, &ask);
    let line = w.book.book(&w.lxf.address);
    assert_eq!((line.bids.len(), line.asks.len()), (0, 0));
}

#[test]
fn only_dead_orders_can_be_pruned() {
    let w = world();
    let me = w.person(1_000, 1_000);
    let bid = w.bid(&me, units(1_000), 1, 0).id;
    let ask = w.ask(&me, units(1_000)).id;
    assert_eq!(said(w.book.try_prune_bid(&w.lxf.address, &bid)), Err(Error::StillGood));
    assert_eq!(said(w.book.try_prune_ask(&w.lxf.address, &ask)), Err(Error::StillGood));
    w.usdc.transfer(&me, &w.treasury, &units(1_000));
    w.book.prune_bid(&w.lxf.address, &bid);
    w.at(SATURDAY + 8 * 24 * HOUR);
    w.book.prune_ask(&w.lxf.address, &ask);
}

#[test]
fn an_ended_bid_does_not_buy() {
    let w = world();
    let buyer = w.person(0, 1_000);
    let now = w.env.ledger().timestamp();
    w.book.place_bid(&buyer, &w.lxf.address, &units(1_000), &0, &0, &(now + HOUR), &w.allow(units(1_000)));
    w.at(now + HOUR);
    assert_eq!(w.quote(units(10)).short, units(10));
}

#[test]
fn a_better_bid_takes_the_place_of_the_worst() {
    let w = world();
    let first = w.person(0, 100);
    w.bid(&first, units(100), 50, 0);
    for _ in 1..MAX_ORDERS {
        w.bid(&w.person(0, 100), units(100), 10, 0);
    }
    assert_eq!(w.try_bid(&w.person(0, 100), units(100), 50, 0), Err(Error::BookFull));
    w.bid(&w.person(0, 100), units(100), 5, 0);
    let line = w.book.book(&w.lxf.address);
    assert_eq!(line.bids.len(), MAX_ORDERS);
    assert!(line.bids.iter().all(|b| b.bid.owner != first));
}

#[test]
fn placing_an_order_can_be_refused() {
    let w = world();
    let me = w.person(1_000, 1_000);
    assert_eq!(w.try_bid(&me, units(9), 0, 0), Err(Error::BadInput));
    assert_eq!(w.try_bid(&me, units(100), 1_001, 0), Err(Error::BadInput));
    assert_eq!(w.try_bid(&me, units(1_001), 0, 0), Err(Error::NotFunded));
    assert_eq!(w.try_ask(&me, units(1_001)), Err(Error::NotFunded));
    for _ in 0..3 {
        w.bid(&me, units(100), 1, 0);
    }
    assert_eq!(w.try_bid(&me, units(100), 1, 0), Err(Error::TooManyOrders));
    let stranger = Address::generate(&w.env);
    assert_eq!(w.try_bid(&stranger, units(100), 0, 0), Err(Error::NotEligible));
}

#[test]
fn exits_that_break_a_rule_are_refused() {
    let w = world();
    three_buyers(&w);
    let seller = w.person(10_000, 0);
    let fund = &w.lxf.address;
    let exit = |who: &Address, fund: &Address, expires: u64| {
        said(w.book.try_exit(who, fund, &units(100), &0, &expires, &plain(who))).map(|_| ())
    };
    assert_eq!(exit(&seller, &w.usdc.address, SATURDAY + 60), Err(Error::NotRegistered));
    assert_eq!(exit(&seller, fund, SATURDAY - 1), Err(Error::QuoteExpired));
    assert_eq!(exit(&seller, fund, SATURDAY + 61), Err(Error::QuoteExpired));
    assert_eq!(exit(&Address::generate(&w.env), fund, SATURDAY + 60), Err(Error::NotEligible));
    assert_eq!(w.try_exit(&seller, 0, 0), Err(Error::BadInput));
    // Monday 19:01 WIB: two hours past the time the next price was due.
    w.at(FRIDAY_CLOSE + 74 * HOUR + 60);
    assert_eq!(exit(&seller, fund, w.env.ledger().timestamp() + 60), Err(Error::NavStale));
}

#[test]
fn orders_can_still_be_placed_without_a_safe_price() {
    let w = world();
    let (seller, buyer) = (w.person(1_000, 0), w.person(0, 1_000));
    w.at(FRIDAY_CLOSE + 100 * HOUR);
    w.ask(&seller, units(1_000));
    let bid = w.bid(&buyer, units(1_000), 0, 0);
    assert_eq!((bid.shares, bid.resting), (0, units(1_000)));
}

/// Random lines and random sales. Whatever happens, no money appears or disappears.
#[test]
fn money_is_conserved() {
    let w = world();
    let mut seed = 7u64;
    let mut dice = |n: u64| {
        seed = seed.wrapping_mul(6_364_136_223_846_793_005).wrapping_add(1_442_695_040_888_963_407);
        (seed >> 33) % n
    };
    let people: std::vec::Vec<_> = (0..10).map(|_| w.person(20_000, 20_000)).collect();
    let mut sales = 0;
    let mut now = SATURDAY;
    for step in 0..160 {
        now += dice(900);
        w.at(now);
        let me = &people[dice(10) as usize];
        let amount = units(10) + dice(4_000 * UNIT as u64) as i128;
        match dice(4) {
            0 => drop(w.try_ask(me, amount)),
            1 => drop(w.try_bid(me, amount, 0, 0)),
            2 => drop(w.try_bid(me, amount, dice(6) as u32, dice(6) as u32 * 100)),
            _ => {
                let before = w.usdc.balance(me);
                let q = w.book.quote(&w.lxf.address, &amount, &Some(me.clone()));
                if let Ok(sale) = w.try_exit(me, amount, q.out) {
                    sales += 1;
                    assert_eq!(sale.out, q.out);
                    assert_eq!(w.usdc.balance(me), before + sale.out);
                    let mut last = 0;
                    for f in sale.fills.iter() {
                        assert!(f.discount >= last && f.buyer != *me);
                        assert!(f.usdc * ONE <= f.shares * (ONE - f.discount));
                        last = f.discount;
                    }
                }
            }
        }
        let lxf: i128 = people.iter().map(|p| w.lxf.balance(p)).sum();
        let usdc: i128 = people.iter().map(|p| w.usdc.balance(p)).sum::<i128>() + w.usdc.balance(&w.treasury);
        assert_eq!((lxf, usdc), (units(200_000), units(200_000)), "step {step}");
        assert_eq!(w.ebb_holds(), (0, 0));
    }
    assert!(sales > 10, "only {sales} sales went through");
}
