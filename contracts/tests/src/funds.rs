//! Several funds on one Ebb: each has its own line, and none can touch another.
use crate::setup::*;
use ebb_types::{Error, NavReport, UNIT};
use mock_funds::{MockFunds, MockFundsClient, START_SHARES};
use mock_issuer::START_USDC;
use soroban_sdk::{
    testutils::{Address as _, IssuerFlags},
    token::{StellarAssetClient, TokenClient},
    vec, Address,
};

pub struct More<'a> {
    pub w: World<'a>,
    pub funds: MockFundsClient<'a>,
    pub a: TokenClient<'a>,
    pub b: TokenClient<'a>,
}

pub fn more<'a>() -> More<'a> {
    let mut w = world();
    let admin = w.issuer.config().admin;
    let id = w.env.register(MockFunds, (&admin, &w.guard.address, &w.usdc.address, &w.issuer.address));
    let funds = MockFundsClient::new(&w.env, &id);
    w.issuer.grant(&id, &0, &units(1_000_000));
    let lxf = w.lxf.address.clone();
    let [a, b] = [0, 1].map(|_| {
        let sac = w.env.register_stellar_asset_contract_v2(Address::generate(&w.env));
        sac.issuer().set_flag(IssuerFlags::RevocableFlag);
        sac.issuer().set_flag(IssuerFlags::RequiredFlag);
        let fund = sac.address();
        StellarAssetClient::new(&w.env, &fund).set_admin(&id);
        w.guard.add_fund(&fund, &w.signers(), &WIB_OFFICE);
        w.book.add_fund(&fund, &Some(id.clone()));
        funds.add_fund(&fund);
        funds.set_holder(&fund, &w.book.address, &true);
        // The helpers sign and trade for whichever fund stands in `lxf`.
        w.lxf = TokenClient::new(&w.env, &fund);
        w.publish(1, FRIDAY_CLOSE, UNIT);
        TokenClient::new(&w.env, &fund)
    });
    w.lxf = TokenClient::new(&w.env, &lxf);
    More { w, funds, a, b }
}

impl More<'_> {
    pub fn visitor(&self) -> Address {
        let who = Address::generate(&self.w.env);
        self.funds.open_account(&who);
        who
    }

    pub fn bid(&self, who: &Address, fund: &TokenClient, usdc: i128, allow: i128) {
        let until = self.w.env.ledger().timestamp() + 7 * 24 * HOUR;
        self.w.book.place_bid(who, &fund.address, &usdc, &0, &0, &until, &self.w.allow(allow));
    }

    fn exit(&self, who: &Address, fund: &TokenClient, shares: i128) -> Result<(), Error> {
        let until = self.w.env.ledger().timestamp() + 60;
        said(self.w.book.try_exit(who, &fund.address, &shares, &0, &until, &plain(who))).map(|_| ())
    }
}

#[test]
fn one_call_opens_every_fund_and_fills_it_up_again() {
    let m = more();
    let me = m.visitor();
    let full = || {
        assert_eq!(m.w.holds(&me), (START_SHARES, START_USDC));
        assert_eq!((m.a.balance(&me), m.b.balance(&me)), (START_SHARES, START_SHARES));
    };
    full();
    m.a.transfer(&me, &m.visitor(), &units(1_000));
    m.funds.open_account(&me);
    full();
}

#[test]
fn a_sale_only_meets_buyers_of_the_same_fund() {
    let m = more();
    let (seller, buyer) = (m.visitor(), m.visitor());
    m.bid(&buyer, &m.a, units(1_000), units(1_000));
    assert_eq!(m.exit(&seller, &m.b, units(100)), Err(Error::NoLiquidity));
    assert_eq!(m.exit(&seller, &m.w.lxf, units(100)), Err(Error::NoLiquidity));
    m.exit(&seller, &m.a, units(100)).unwrap();
    assert_eq!(m.a.balance(&buyer), START_SHARES + units(100));
    assert_eq!(m.b.balance(&buyer), START_SHARES);
    assert_eq!(m.w.lxf.balance(&buyer), START_SHARES);
    assert_eq!(m.a.balance(&m.w.book.address), 0);
}

#[test]
fn one_allowance_serves_bids_in_two_funds() {
    let m = more();
    let (seller, buyer) = (m.visitor(), m.visitor());
    m.bid(&buyer, &m.a, units(1_000), units(1_000));
    // The second allowance replaces the first, so it has to cover both bids.
    m.bid(&buyer, &m.b, units(1_000), units(2_000));
    m.exit(&seller, &m.a, units(1_000)).unwrap();
    m.exit(&seller, &m.b, units(1_000)).unwrap();
    assert_eq!(m.w.usdc.balance(&buyer), START_USDC - units(2_000));
}

#[test]
fn a_late_price_stops_its_own_fund_only() {
    let mut m = more();
    let (seller, buyer) = (m.visitor(), m.visitor());
    // Monday 21:00: the price due at 17:00 came for one fund and not for the other.
    m.w.at(MONDAY + 13 * HOUR);
    m.w.lxf = TokenClient::new(&m.w.env, &m.a.address);
    m.w.publish(2, MONDAY + 9 * HOUR, UNIT);
    for fund in [&m.a, &m.b] {
        m.bid(&buyer, fund, units(500), units(1_000));
    }
    assert_eq!(m.exit(&seller, &m.b, units(100)), Err(Error::NavStale));
    m.exit(&seller, &m.a, units(100)).unwrap();
}

#[test]
fn a_price_signed_for_one_fund_is_worthless_for_another() {
    let m = more();
    let as_of = SATURDAY;
    let sigs = vec![&m.w.env, m.w.sign(&m.w.keys[0], 2, as_of, UNIT), m.w.sign(&m.w.keys[1], 2, as_of, UNIT)];
    let report = NavReport { seq: 2, as_of };
    assert!(m.w.guard.try_submit_nav(&m.a.address, &report, &sigs).is_err());
    m.w.guard.submit_nav(&m.w.lxf.address, &report, &sigs);
}

#[test]
fn shares_are_cashed_in_from_the_reserve() {
    let m = more();
    let me = m.visitor();
    let reserve = m.w.usdc.balance(&m.funds.address);
    assert_eq!(m.funds.redeem(&me, &m.a.address, &units(1_000)), units(1_000));
    assert_eq!(m.w.usdc.balance(&me), START_USDC + units(1_000));
    assert_eq!(m.w.usdc.balance(&m.funds.address), reserve - units(1_000));
    assert_eq!((m.a.balance(&me), m.b.balance(&me)), (START_SHARES - units(1_000), START_SHARES));
    assert_eq!(said(m.funds.try_redeem(&me, &m.a.address, &0)), Err(Error::BadInput));
    assert_eq!(said(m.funds.try_redeem(&me, &m.w.lxf.address, &1)), Err(Error::NotRegistered));
}

#[test]
fn nobody_acts_without_their_own_signature() {
    let m = more();
    let me = m.visitor();
    m.w.env.set_auths(&[]);
    assert!(m.funds.try_add_fund(&m.w.usdc.address).is_err());
    assert!(m.funds.try_grant(&m.a.address, &me, &1).is_err());
    assert!(m.funds.try_set_holder(&m.a.address, &me, &false).is_err());
    assert!(m.funds.try_redeem(&me, &m.a.address, &1).is_err());
    assert!(m.funds.try_open_account(&me).is_err());
}
