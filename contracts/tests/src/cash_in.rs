//! Orders that end at the fund: buyers take what they want first, and the fund pays for the rest.
use crate::funds::{more, More};
use crate::setup::*;
use ebb_book::{Placed, FEE_DIVISOR};
use ebb_types::{Error, UNIT};
use mock_funds::START_SHARES;
use mock_issuer::START_USDC;
use soroban_sdk::{contract, contractimpl, contracttype, token::TokenClient, Address, Env};

const DAY: u64 = 24 * HOUR;

impl More<'_> {
    /// Sells until Monday morning; what is left then goes to the fund.
    fn try_leave(&self, who: &Address, fund: &Address, shares: i128, until: u64, to_fund: bool) -> Result<Placed, Error> {
        said(self.w.book.try_place_ask(who, fund, &shares, &until, &to_fund, &self.w.allow(shares)))
    }

    fn leave(&self, who: &Address, shares: i128) -> u64 {
        self.try_leave(who, &self.a.address, shares, MONDAY, true).unwrap().id
    }

    fn cash_in(&self, id: u64) -> Result<i128, Error> {
        said(self.w.book.try_cash_in(&self.a.address, &id))
    }

    fn holds(&self, who: &Address) -> (i128, i128) {
        (self.a.balance(who), self.w.usdc.balance(who))
    }
}

#[test]
fn buyers_go_first_and_the_fund_pays_for_the_rest() {
    let m = more();
    let (seller, early, late) = (m.visitor(), m.visitor(), m.visitor());
    m.bid(&early, &m.a, units(1_000), units(1_000));

    // One signature: 1,000 are sold at once and 9,000 wait.
    let placed = m.try_leave(&seller, &m.a.address, units(10_000), MONDAY, true).unwrap();
    assert_eq!((placed.shares, placed.resting), (units(1_000), units(9_000)));
    // Another buyer comes on Sunday.
    m.w.at(SATURDAY + DAY);
    m.bid(&late, &m.a, units(2_000), units(2_000));
    assert_eq!(m.a.balance(&seller), START_SHARES - units(3_000));

    // On Monday the fund takes the last 7,000. Ebb asks a fee for the introductions only.
    m.w.at(MONDAY);
    assert_eq!(m.cash_in(placed.id), Ok(units(7_000)));
    let fees = units(3_000) / FEE_DIVISOR;
    assert_eq!(m.holds(&seller), (START_SHARES - units(10_000), START_USDC + units(10_000) - fees));
    assert_eq!(m.holds(&m.w.book.address), (0, 0));
    assert!(m.w.book.book(&m.a.address).asks.is_empty());
    assert_eq!(m.cash_in(placed.id), Err(Error::NotFound), "it cannot be paid twice");
}

#[test]
fn anyone_can_deliver_it_and_nobody_but_the_seller_is_paid() {
    let m = more();
    let seller = m.visitor();
    let id = m.leave(&seller, units(500));
    m.w.at(MONDAY);
    m.w.env.set_auths(&[]);
    assert_eq!(m.cash_in(id), Ok(units(500)));
    assert_eq!(m.holds(&seller), (START_SHARES - units(500), START_USDC + units(500)));
}

#[test]
fn the_fund_waits_until_the_order_has_ended() {
    let m = more();
    let (seller, buyer) = (m.visitor(), m.visitor());
    let id = m.leave(&seller, units(500));
    m.w.at(MONDAY - 1);
    assert_eq!(m.cash_in(id), Err(Error::StillGood));
    // From that second on it is no longer for sale, so no share can go both ways.
    m.w.at(MONDAY);
    m.bid(&buyer, &m.a, units(500), units(500));
    assert_eq!(m.a.balance(&buyer), START_SHARES);
    assert_eq!(m.cash_in(id), Ok(units(500)));
}

#[test]
fn an_ordinary_order_never_goes_to_the_fund() {
    let m = more();
    let seller = m.visitor();
    let id = m.try_leave(&seller, &m.a.address, units(500), MONDAY, false).unwrap().id;
    m.w.at(MONDAY);
    assert_eq!(m.cash_in(id), Err(Error::BadInput));
    assert_eq!(m.holds(&seller), (START_SHARES, START_USDC));
}

#[test]
fn a_fund_without_a_door_does_not_take_such_orders() {
    let m = more();
    let seller = m.visitor();
    assert_eq!(m.try_leave(&seller, &m.w.lxf.address, units(500), MONDAY, true).map(|_| ()), Err(Error::BadInput));
}

#[test]
fn a_cancelled_order_stays_cancelled() {
    let m = more();
    let seller = m.visitor();
    let id = m.leave(&seller, units(500));
    m.w.book.cancel_ask(&seller, &m.a.address, &id);
    m.w.at(MONDAY);
    assert_eq!(m.cash_in(id), Err(Error::NotFound));

    // The seller may also still change their mind after the order has ended.
    let id = m.try_leave(&seller, &m.a.address, units(500), MONDAY + 1, true).unwrap().id;
    m.w.at(MONDAY + HOUR);
    m.w.book.cancel_ask(&seller, &m.a.address, &id);
    assert_eq!(m.cash_in(id), Err(Error::NotFound));
}

#[test]
fn only_shares_still_in_the_wallet_are_cashed_in() {
    let m = more();
    let (seller, friend) = (m.visitor(), m.visitor());
    let id = m.leave(&seller, units(500));
    m.a.transfer(&seller, &friend, &(START_SHARES - units(200)));
    m.w.at(MONDAY);
    assert_eq!(m.cash_in(id), Ok(units(200)));
    assert_eq!(m.a.balance(&seller), 0);

    let id = m.leave_later(&friend);
    m.a.transfer(&friend, &seller, &m.a.balance(&friend));
    m.w.at(MONDAY + 2 * HOUR);
    assert_eq!(m.cash_in(id), Err(Error::NotFunded));
}

impl More<'_> {
    fn leave_later(&self, who: &Address) -> u64 {
        self.try_leave(who, &self.a.address, units(100), MONDAY + HOUR, true).unwrap().id
    }
}

#[test]
fn others_cannot_clear_it_away_before_the_fund_has_paid() {
    let m = more();
    let (seller, other) = (m.visitor(), m.visitor());
    let id = m.leave(&seller, units(500));
    m.w.at(MONDAY + HOUR);
    let prune = |id: u64| said(m.w.book.try_prune_ask(&m.a.address, &id));
    assert_eq!(prune(id), Err(Error::StillGood));
    // A new order sweeps out the ended ones, but not this one.
    m.leave_later_than(&other, MONDAY + 2 * HOUR);
    assert_eq!(m.cash_in(id), Ok(units(500)));

    // A week later the place in line is free again.
    let id = m.leave_later_than(&seller, MONDAY + 3 * HOUR);
    m.w.at(MONDAY + 3 * HOUR + 7 * DAY);
    assert_eq!(prune(id), Ok(()));
}

impl More<'_> {
    fn leave_later_than(&self, who: &Address, until: u64) -> u64 {
        self.try_leave(who, &self.a.address, units(500), until, true).unwrap().id
    }
}

#[test]
fn an_empty_wallet_does_not_keep_a_place_in_line() {
    let m = more();
    let (seller, friend) = (m.visitor(), m.visitor());
    let id = m.leave(&seller, units(500));
    m.a.transfer(&seller, &friend, &START_SHARES);
    m.w.at(MONDAY);
    assert_eq!(said(m.w.book.try_prune_ask(&m.a.address, &id)), Ok(()));
}

#[test]
fn without_a_safe_price_nothing_leaves_the_wallet() {
    let m = more();
    let seller = m.visitor();
    let id = m.try_leave(&seller, &m.a.address, units(500), MONDAY + 13 * HOUR, true).unwrap().id;
    // Monday 21:00, and the price due at 17:00 never came.
    m.w.at(MONDAY + 13 * HOUR);
    assert_eq!(m.cash_in(id), Err(Error::NavStale));
    assert_eq!(m.holds(&seller), (START_SHARES, START_USDC));
}

/// A fund that burns the shares and pays a share of the price that the test picks, in percent.
#[contract]
pub struct StingyDoor;

#[contracttype]
enum Said {
    Usdc,
    Percent,
}

#[contractimpl]
impl StingyDoor {
    pub fn __constructor(env: Env, usdc: Address, percent: i128) {
        env.storage().instance().set(&Said::Usdc, &usdc);
        env.storage().instance().set(&Said::Percent, &percent);
    }

    pub fn redeem(env: Env, holder: Address, fund: Address, shares: i128) -> i128 {
        holder.require_auth();
        let (usdc, percent): (Address, i128) = (env.storage().instance().get(&Said::Usdc).unwrap(), env.storage().instance().get(&Said::Percent).unwrap());
        TokenClient::new(&env, &fund).burn(&holder, &shares);
        TokenClient::new(&env, &usdc).transfer(&env.current_contract_address(), &holder, &(shares * percent / 100));
        // It claims to have paid in full.
        shares
    }
}

fn paid_by_a_fund_that_gives(percent: i128) -> Result<i128, Error> {
    let w = world();
    let sac = w.env.register_stellar_asset_contract_v2(w.issuer.address.clone());
    let fund = TokenClient::new(&w.env, &sac.address());
    let door = w.env.register(StingyDoor, (&w.usdc.address, percent));
    w.issuer.grant(&door, &0, &units(1_000));
    w.guard.add_fund(&fund.address, &w.signers(), &WIB_OFFICE);
    w.book.add_fund(&fund.address, &Some(door));
    let sigs = soroban_sdk::vec![&w.env, w.sign_for(&fund.address, &w.keys[0], 1, FRIDAY_CLOSE, UNIT), w.sign_for(&fund.address, &w.keys[1], 1, FRIDAY_CLOSE, UNIT)];
    w.guard.submit_nav(&fund.address, &ebb_types::NavReport { seq: 1, as_of: FRIDAY_CLOSE }, &sigs);

    let seller = w.person(0, 0);
    soroban_sdk::token::StellarAssetClient::new(&w.env, &fund.address).mint(&seller, &units(100));
    let id = w.book.place_ask(&seller, &fund.address, &units(100), &MONDAY, &true, &w.allow(units(100))).id;
    w.at(MONDAY);
    let paid = said(w.book.try_cash_in(&fund.address, &id));
    let left = if paid.is_ok() { 0 } else { units(100) };
    assert_eq!((fund.balance(&seller), w.usdc.balance(&seller)), (left, paid.unwrap_or(0)));
    paid
}

#[test]
fn a_fund_that_pays_too_little_gets_nothing() {
    assert_eq!(paid_by_a_fund_that_gives(98), Err(Error::FundRefused));
    assert_eq!(paid_by_a_fund_that_gives(0), Err(Error::FundRefused));
}

#[test]
fn what_arrived_counts_not_what_the_fund_says() {
    assert_eq!(paid_by_a_fund_that_gives(99), Ok(units(99)));
    assert_eq!(paid_by_a_fund_that_gives(100), Ok(units(100)));
}

#[test]
fn a_fund_that_cannot_pay_leaves_the_order_for_later() {
    let m = more();
    let seller = m.visitor();
    let id = m.leave(&seller, units(500));
    m.w.at(MONDAY);
    let drain = m.w.usdc.balance(&m.funds.address);
    m.w.usdc.transfer(&m.funds.address, &m.w.treasury, &drain);
    assert_eq!(m.cash_in(id), Err(Error::FundRefused));
    assert_eq!(m.holds(&seller), (START_SHARES, START_USDC));
    // The next try works.
    m.w.usdc.transfer(&m.w.treasury, &m.funds.address, &drain);
    assert_eq!(m.cash_in(id), Ok(units(500)));
}
