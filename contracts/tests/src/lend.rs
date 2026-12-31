//! The demo lender: it lends no more than Ebb can sell the shares for, and a bad loan is repaid by selling them there.
use crate::setup::*;
use ebb_types::{Error as EbbError, UNIT};
use lend_demo::{Borrowed, Config, Error, LendDemo, LendDemoClient, Liquidated, LiquidatedEvent, Repaid};
use soroban_sdk::{
    testutils::{storage::{Instance, Persistent}, Events},
    Address, Event,
};

const LTV: u32 = 9_000;
const MOST_OFF: u32 = 50;
const TTL: u32 = 17_280 * 60;

pub struct Market<'a> {
    pub w: World<'a>,
    pub lend: LendDemoClient<'a>,
}

/// A market with 10,000 USDC to lend: 90% of the full price, at most 0.5% off, 1% interest a minute.
pub fn market_in(w: World) -> Market {
    let id = w.env.register(LendDemo, (config(&w, LTV, MOST_OFF),));
    w.issuer.set_holder(&id, &true);
    let lend = LendDemoClient::new(&w.env, &id);
    let lender = w.person(0, 10_000);
    lend.fund_market(&lender, &units(10_000));
    Market { lend, w }
}

fn config(w: &World, ltv_bps: u32, max_discount_bps: u32) -> Config {
    Config { book: w.book.address.clone(), usdc: w.usdc.address.clone(), ltv_bps, max_discount_bps, rate_bps_per_min: 100 }
}

fn market<'a>() -> Market<'a> {
    market_in(world())
}

/// Either the market's own number or, passed on, one of Ebb's.
fn code<T, C: std::fmt::Debug, E: std::fmt::Debug>(r: Result<Result<T, C>, Result<Error, E>>) -> Result<T, Error> {
    said_by(r)
}

fn said_by<T, C: std::fmt::Debug, X, E: std::fmt::Debug>(r: Result<Result<T, C>, Result<X, E>>) -> Result<T, X> {
    match r {
        Ok(v) => Ok(v.unwrap()),
        Err(e) => Err(e.unwrap()),
    }
}

impl Market<'_> {
    pub fn minutes(&self, n: u64) {
        self.w.at(self.w.env.ledger().timestamp() + n * 60);
    }

    /// Someone with this many shares, who has borrowed against all of them.
    pub fn borrowed(&self, shares: i128, usdc: i128) -> (Address, u64) {
        let owner = self.w.person(shares, 0);
        let id = self.lend.borrow(&owner, &self.w.lxf.address, &units(shares), &usdc);
        (owner, id)
    }

    /// Without anybody's signature.
    pub fn liquidate(&self, loan: u64) -> Result<Liquidated, Error> {
        self.w.env.set_auths(&[]);
        let done = code(self.lend.try_liquidate(&loan, &0));
        self.w.env.mock_all_auths();
        done
    }

    fn buyer(&self, usdc: i128, base: u32, rate: u32) -> Address {
        let who = self.w.person(0, usdc);
        self.w.bid(&who, units(usdc), base, rate);
        who
    }

    fn limit(&self, shares: i128) -> i128 {
        self.lend.limit(&self.w.lxf.address, &units(shares))
    }

    fn holds(&self) -> (i128, i128) {
        self.w.holds(&self.lend.address)
    }
}

/// The call was refused with one of Ebb's own numbers.
macro_rules! ebb_refused {
    ($call:expr, $error:expr) => {
        match $call {
            Err(Err(e)) => assert_eq!(e, soroban_sdk::InvokeError::Contract($error as u32)),
            other => panic!("{other:?}"),
        }
    };
}

#[test]
fn depth_counts_only_buyers_within_the_discount() {
    let w = world();
    let fund = &w.lxf.address;
    for (usdc, base) in [(100, 0), (200, 10), (400, 60)] {
        w.bid(&w.person(0, usdc), units(usdc), base, 0);
    }
    let depth = |most: u32| w.book.depth(fund, &units(1_000), &most);

    let full = depth(0);
    assert_eq!((full.shares, full.sellable, full.at_nav, full.discounted), (units(1_000), units(100), units(100), 0));
    assert_eq!((full.out, full.nav), (units(100) - UNIT / 100, UNIT));
    assert_eq!(depth(9), full);
    // A buyer who asks for exactly the most still counts.
    let some = depth(10);
    // What a buyer pays is rounded down.
    assert_eq!((some.at_nav, some.discounted), (units(100), units(200) - 1));
    assert!(some.sellable > units(300) && some.sellable < units(301));
    assert_eq!(depth(59), some);

    let (all, quote) = (depth(u32::MAX), w.quote(units(1_000)));
    assert_eq!((all.out, all.sellable, all.at_nav, all.nav, all.wait), (quote.out, quote.shares - quote.short, quote.crossed, quote.nav, quote.wait));
    assert_eq!(all.discounted, quote.fills.iter().filter(|f| f.discount > 0).map(|f| f.usdc).sum::<i128>());
    assert_eq!(depth(60), all);
}

#[test]
fn depth_reaches_no_more_buyers_than_one_sale() {
    let w = world();
    for _ in 0..5 {
        w.bid(&w.person(0, 100), units(100), 0, 0);
    }
    assert_eq!(w.book.depth(&w.lxf.address, &units(500), &0).sellable, units(400));
}

#[test]
fn depth_says_nothing_without_a_safe_price() {
    let w = world();
    let ask = |fund: &Address, shares: i128| said(w.book.try_depth(fund, &shares, &50)).map(|_| ());
    assert_eq!(ask(&w.lxf.address, 0), Err(EbbError::BadInput));
    assert_eq!(ask(&w.lxf.address, -1), Err(EbbError::BadInput));
    assert_eq!(ask(&w.lxf.address, 1), Ok(()));
    assert_eq!(ask(&w.usdc.address, units(1)), Err(EbbError::NotRegistered));
    w.at(SATURDAY + 5 * 24 * HOUR);
    assert_eq!(ask(&w.lxf.address, units(1)), Err(EbbError::NavStale));
}

#[test]
fn limit_never_exceeds_what_ebb_can_sell() {
    let m = market();
    let fund = &m.w.lxf.address;
    assert_eq!(m.limit(100), 0, "nobody is buying");
    // The line grows, first with buyers who ask for too much.
    for (usdc, base, rate) in [(500, 51, 0), (30, 0, 0), (40, 20, 0), (25, 1, 300), (200, 50, 0)] {
        m.buyer(usdc, base, rate);
        for shares in [1, 60, 100, 250, 1_000] {
            let (limit, now) = (m.limit(shares), m.w.book.depth(fund, &units(shares), &MOST_OFF));
            assert_eq!(limit, now.out.min(units(shares) * 9 / 10));
        }
    }
    assert_eq!(m.limit(100), units(90));
}

#[test]
fn limit_follows_the_price() {
    let m = market();
    m.buyer(1_000, 0, 0);
    m.w.publish(2, FRIDAY_CLOSE + 1, UNIT * 102 / 100);
    assert_eq!(m.limit(100), units(918) / 10);
}

#[test]
fn borrow_over_limit_is_refused() {
    let m = market();
    m.buyer(1_000, 0, 0);
    let owner = m.w.person(100, 0);
    let borrow = |usdc: i128| code(m.lend.try_borrow(&owner, &m.w.lxf.address, &units(100), &usdc));
    assert_eq!(borrow(units(90) + 1), Err(Error::OverLimit));
    assert_eq!(m.w.holds(&owner), (units(100), 0));
    assert_eq!(borrow(units(90)), Ok(1));
    assert_eq!(m.w.holds(&owner), (0, units(90)));
    assert_eq!(m.holds(), (units(100), units(10_000 - 90)));
    let loan = m.lend.loan(&1);
    assert_eq!((loan.id, loan.owner, loan.shares, loan.debt, loan.opened_at), (1, owner, units(100), units(90), SATURDAY));
}

#[test]
fn a_loan_needs_an_amount_a_price_and_a_signature() {
    let m = market();
    m.buyer(1_000, 0, 0);
    let (owner, fund) = (m.w.person(100, 0), &m.w.lxf.address);
    for usdc in [0, -1] {
        ebb_refused!(m.lend.try_borrow(&owner, fund, &units(100), &usdc), EbbError::BadInput);
    }
    ebb_refused!(m.lend.try_borrow(&owner, fund, &0, &1), EbbError::BadInput);
    m.w.env.set_auths(&[]);
    assert!(m.lend.try_borrow(&owner, fund, &units(100), &1).is_err());
    assert!(m.lend.try_fund_market(&owner, &1).is_err());
    m.w.env.mock_all_auths();
    m.w.at(SATURDAY + 5 * 24 * HOUR);
    ebb_refused!(m.lend.try_borrow(&owner, fund, &units(100), &1), EbbError::NavStale);
    assert_eq!(m.w.holds(&owner), (units(100), 0));
}

#[test]
fn the_market_lends_all_it_has_and_no_more() {
    let m = market();
    m.buyer(100_000, 0, 0);
    let owner = m.w.person(20_000, 0);
    let borrow = |usdc: i128| code(m.lend.try_borrow(&owner, &m.w.lxf.address, &units(20_000), &usdc));
    assert_eq!(borrow(units(10_000) + 1), Err(Error::MarketEmpty));
    assert_eq!(borrow(units(10_000)), Ok(1));
    assert_eq!(m.holds(), (units(20_000), 0));
}

#[test]
fn healthy_loan_cannot_be_liquidated() {
    let m = market();
    m.buyer(1_000, 0, 0);
    let (_, exact) = m.borrowed(100, units(90));
    let (_, small) = m.borrowed(100, units(50));
    assert!(m.lend.healthy(&exact), "a debt of exactly the limit is fine");
    assert_eq!(m.liquidate(exact), Err(Error::StillHealthy));
    m.w.at(SATURDAY + 1);
    assert!(!m.lend.healthy(&exact) && m.lend.healthy(&small));
    assert_eq!(m.liquidate(small), Err(Error::StillHealthy));
    assert!(m.liquidate(exact).is_ok());
}

#[test]
fn the_debt_grows_by_the_second_and_rounds_up() {
    let m = market();
    m.buyer(1_000, 0, 0);
    let (_, id) = m.borrowed(100, units(60));
    assert_eq!(m.lend.owed(&id), units(60));
    m.w.at(SATURDAY + 1);
    assert_eq!(m.lend.owed(&id), units(60) + units(1) / 100);
    m.w.at(SATURDAY + 600);
    assert_eq!(m.lend.owed(&id), units(66));
    let (_, tiny) = m.borrowed(100, 1);
    assert_eq!(m.lend.owed(&tiny), 1);
    m.w.at(SATURDAY + 601);
    assert_eq!(m.lend.owed(&tiny), 2);
}

#[test]
fn liquidation_repays_in_full_at_nav_first() {
    let m = market();
    let (investor, firm) = (m.buyer(60, 0, 0), m.buyer(1_000, 10, 0));
    let (owner, id) = m.borrowed(100, units(90));
    m.minutes(3);
    let done = m.liquidate(id).unwrap();

    let owed = units(927) / 10;
    let out = units(60) + units(40) * 999 / 1_000 - UNIT / 100;
    assert_eq!((done.loan, done.shares, done.owed, done.repaid, done.bad_debt), (id, units(100), owed, owed, 0));
    assert_eq!((done.at_nav, done.out, done.to_owner), (units(60), out, out - owed));
    assert_eq!((m.w.lxf.balance(&investor), m.w.lxf.balance(&firm)), (units(60), units(40)));
    assert_eq!(m.w.holds(&owner), (0, units(90) + out - owed));
    assert_eq!(m.holds(), (0, units(10_000) + units(27) / 10), "the lender earned the interest");
    assert_eq!(m.w.ebb_holds(), (0, 0));
    assert!(done.sale > 0);
    assert_eq!(m.liquidate(id), Err(Error::LoanNotFound));
}

#[test]
fn liquidation_uses_firms_after_full_price_buyers() {
    let m = market();
    // They stand in line the wrong way round.
    let [dear, cheap, full] = [(1_000, 40), (30, 5), (50, 0)].map(|(usdc, base)| m.buyer(usdc, base, 0));
    let (_, id) = m.borrowed(100, units(80));
    m.minutes(13);
    let done = m.liquidate(id).unwrap();
    assert_eq!((done.at_nav, m.w.lxf.balance(&full)), (units(50), units(50)));
    let second = m.w.lxf.balance(&cheap);
    assert!(second > units(30) && second < units(31));
    assert_eq!(m.w.lxf.balance(&dear), units(50) - second);
}

#[test]
fn liquidation_without_enough_buyers_fails_whole() {
    let m = market();
    let buyer = m.buyer(1_000, 0, 0);
    let (owner, id) = m.borrowed(100, units(90));
    m.minutes(1);
    // The buyer spends most of the money elsewhere. A firm that asks for a lot is no help.
    m.w.usdc.transfer(&buyer, &m.w.treasury, &units(950));
    let greedy = m.buyer(1_000, 51, 0);
    let before = (m.holds(), m.w.holds(&buyer), m.w.holds(&greedy), m.w.holds(&owner), m.lend.loan(&id));
    ebb_refused!(m.lend.try_liquidate(&id, &0), EbbError::NoLiquidity);
    assert_eq!(before, (m.holds(), m.w.holds(&buyer), m.w.holds(&greedy), m.w.holds(&owner), m.lend.loan(&id)));

    // Later the money is back, and so is the sale.
    m.w.usdc.transfer(&m.w.treasury, &buyer, &units(950));
    assert_eq!(m.liquidate(id).unwrap().bad_debt, 0);
}

/// The limit falls when buyers leave. That alone must not cost an owner more than the largest discount.
#[test]
fn a_thin_line_cannot_be_used_to_buy_the_shares_cheaply() {
    let m = market();
    let buyer = m.buyer(1_000, 0, 0);
    let (_, id) = m.borrowed(100, units(80));
    m.w.usdc.transfer(&buyer, &m.w.treasury, &units(1_000));
    m.buyer(1_000, 1_000, 0);
    assert!(!m.lend.healthy(&id));
    ebb_refused!(m.lend.try_liquidate(&id, &0), EbbError::NoLiquidity);
    // With buyers for all the shares again, the same loan is simply healthy.
    m.buyer(1_000, 50, 0);
    assert_eq!(m.liquidate(id), Err(Error::StillHealthy));
}

#[test]
fn whoever_liquidates_can_ask_for_a_minimum() {
    let m = market();
    m.buyer(1_000, 0, 0);
    let (_, id) = m.borrowed(100, units(90));
    m.minutes(1);
    ebb_refused!(m.lend.try_liquidate(&id, &units(100)), EbbError::Slippage);
    assert_eq!(m.lend.liquidate(&id, &(units(100) - UNIT / 100)).out, units(100) - UNIT / 100);
}

/// Nobody came for a quarter of an hour at 1% a minute. The receipt then says what is missing.
#[test]
fn a_loan_left_for_too_long_shows_its_bad_debt() {
    let m = market();
    m.buyer(1_000, 0, 0);
    let (owner, id) = m.borrowed(100, units(90));
    m.minutes(15);
    let done = m.liquidate(id).unwrap();
    assert_eq!((done.owed, done.repaid, done.to_owner), (units(1_035) / 10, done.out, 0));
    assert_eq!(done.bad_debt, done.owed - done.out);
    assert_eq!(m.w.usdc.balance(&owner), units(90));
    assert_eq!(m.holds(), (0, units(10_000 - 90) + done.out));
}

#[test]
fn an_owner_who_cannot_be_paid_cannot_block_it() {
    let m = market();
    m.buyer(1_000, 0, 0);
    let (owner, id) = m.borrowed(100, units(90));
    soroban_sdk::token::StellarAssetClient::new(&m.w.env, &m.w.usdc.address).set_authorized(&owner, &false);
    m.minutes(2);
    let done = m.liquidate(id).unwrap();
    assert_eq!((done.to_owner, done.bad_debt), (0, 0));
    assert_eq!(m.holds(), (0, units(10_000 - 90) + done.out));
}

#[test]
fn anyone_can_liquidate_only_the_owner_can_repay() {
    let m = market();
    m.buyer(1_000, 0, 0);
    let (owner, id) = m.borrowed(100, units(80));
    let other = m.w.person(0, 1_000);
    m.minutes(5);
    assert_eq!(code(m.lend.try_repay(&other, &id, &units(1_000))), Err(Error::NotOwner));
    assert_eq!(code(m.lend.try_repay(&owner, &id, &(units(84) - 1))), Err(Error::TooLittle));
    m.w.env.set_auths(&[]);
    assert!(m.lend.try_repay(&owner, &id, &units(84)).is_err());
    m.w.env.mock_all_auths();
    m.w.issuer.grant(&owner, &0, &units(20));
    // They sign for up to 90 and pay 84.
    assert_eq!(m.lend.repay(&owner, &id, &units(90)), units(84));
    assert_eq!(m.w.holds(&owner), (units(100), units(16)));
    assert_eq!(m.holds(), (0, units(10_004)));
    assert_eq!(code(m.lend.try_repay(&owner, &id, &units(90))), Err(Error::LoanNotFound));

    // This one is sold without the owner's signature, see `liquidate` above.
    let (_, id) = m.borrowed(100, units(90));
    m.minutes(1);
    assert!(m.liquidate(id).is_ok());
}

#[test]
fn exactly_the_debt_is_enough_to_repay() {
    let m = market();
    m.buyer(1_000, 0, 0);
    let (owner, id) = m.borrowed(100, units(80));
    assert_eq!(m.lend.repay(&owner, &id, &units(80)), units(80));
    assert_eq!(m.w.holds(&owner), (units(100), 0));
}

#[test]
fn market_holds_no_shares_after_liquidation() {
    let m = market();
    m.buyer(1_000, 0, 0);
    let loans = [100, 37, 250].map(|shares| m.borrowed(shares, units(shares) * 9 / 10).1);
    assert_eq!(loans, [1, 2, 3]);
    m.minutes(1);
    for (id, left) in loans.into_iter().zip([287, 250, 0]) {
        assert_eq!(m.liquidate(id).unwrap().bad_debt, 0);
        assert_eq!(m.holds().0, units(left));
    }
    assert_eq!(m.w.ebb_holds(), (0, 0));
}

#[test]
fn a_loan_that_does_not_exist_has_no_answers() {
    let m = market();
    assert_eq!(code(m.lend.try_loan(&9)).map(|_| ()), Err(Error::LoanNotFound));
    assert_eq!(code(m.lend.try_owed(&9)), Err(Error::LoanNotFound));
    assert_eq!(code(m.lend.try_healthy(&9)), Err(Error::LoanNotFound));
}

#[test]
fn a_market_that_could_lend_more_than_a_sale_brings_cannot_be_made() {
    let w = world();
    let make = |ltv: u32, off: u32| std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| w.env.register(LendDemo, (config(&w, ltv, off),))));
    assert!(make(0, 50).is_err());
    assert!(make(9_950, 50).is_err());
    let id = make(9_949, 50).unwrap();
    assert_eq!(LendDemoClient::new(&w.env, &id).config(), config(&w, 9_949, 50));
}

#[test]
fn every_step_leaves_an_event() {
    let m = market();
    m.buyer(1_000, 0, 0);
    let (env, me, fund) = (&m.w.env, &m.lend.address, m.w.lxf.address.clone());
    let said = |event: &dyn Fn() -> soroban_sdk::xdr::ContractEvent| {
        let all = env.events().all().filter_by_contract(me);
        assert_eq!(all.events().last(), Some(&event()));
    };
    let owner = m.w.person(200, 100);
    let id = m.lend.borrow(&owner, &fund, &units(100), &units(90));
    said(&|| Borrowed { owner: owner.clone(), loan: id, fund: fund.clone(), shares: units(100), usdc: units(90) }.to_xdr(env, me));
    m.lend.repay(&owner, &id, &units(95));
    said(&|| Repaid { owner: owner.clone(), loan: id, usdc: units(90) }.to_xdr(env, me));

    let id = m.lend.borrow(&owner, &fund, &units(100), &units(90));
    m.minutes(1);
    let d = m.lend.liquidate(&id, &0);
    said(&|| {
        LiquidatedEvent {
            owner: owner.clone(), loan: id, fund: fund.clone(), shares: d.shares, owed: d.owed, out: d.out, at_nav: d.at_nav,
            repaid: d.repaid, to_owner: d.to_owner, bad_debt: d.bad_debt, sale: d.sale,
        }
        .to_xdr(env, me)
    });
}

#[test]
fn the_ledger_keeps_a_loan_for_sixty_days() {
    let m = market();
    m.buyer(1_000, 0, 0);
    m.borrowed(100, units(90));
    m.w.env.as_contract(&m.lend.address, || {
        assert_eq!(m.w.env.storage().instance().get_ttl(), TTL);
        let keys = m.w.env.storage().persistent().all();
        assert_eq!(keys.len(), 1);
        assert_eq!(m.w.env.storage().persistent().get_ttl(&keys.keys().get_unchecked(0)), TTL);
    });
}
