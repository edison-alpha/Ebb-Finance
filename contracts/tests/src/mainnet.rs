//! Ebb against real funds: the token contracts, issuer rules and holders as they are on Stellar's main
//! network, copied by `contracts/mainnet.mjs`. Only two things are pretended here: the signatures, and
//! the place where the fund takes shares back, because no issuer has opened one to us.
use crate::cash_in::StingyDoor;
use crate::setup::*;
use ebb_types::{Error, UNIT};
use soroban_ledger_snapshot::LedgerSnapshot;
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token::{StellarAssetClient, TokenClient},
    xdr::{LedgerEntry, LedgerEntryData, LedgerEntryExt, LedgerKey, Limits, ReadXdr},
    Address, Env, String,
};
use std::boxed::Box;

const COPY: &str = include_str!("../mainnet.txt");
/// SHA-256 of "Public Global Stellar Network ; September 2015".
const MAINNET: [u8; 32] = [
    0x7a, 0xc3, 0x39, 0x97, 0x54, 0x4e, 0x31, 0x75, 0xd2, 0x66, 0xbd, 0x02, 0x24, 0x39, 0xb2, 0x2c, 0xdb, 0x16, 0x50, 0x8c, 0x01, 0x16, 0x3f, 0x26,
    0xe5, 0xcb, 0x2a, 0x3e, 0x10, 0x45, 0xa9, 0x79,
];

fn rows(kind: &'static str) -> impl Iterator<Item = std::vec::Vec<&'static str>> {
    COPY.lines().map(|line| line.split(' ').collect::<std::vec::Vec<_>>()).filter(move |row| row[0] == kind)
}

fn main_network() -> Env {
    let ledger = rows("ledger").next().unwrap();
    let ledger_entries = rows("entry")
        .map(|row| {
            let key = LedgerKey::from_xdr_base64(row[3], Limits::none()).unwrap();
            let data = LedgerEntryData::from_xdr_base64(row[4], Limits::none()).unwrap();
            let entry = LedgerEntry { last_modified_ledger_seq: row[2].parse().unwrap(), data, ext: LedgerEntryExt::V0 };
            (Box::new(key), (Box::new(entry), row[1].parse().ok()))
        })
        .collect();
    Env::from_ledger_snapshot(LedgerSnapshot {
        protocol_version: Env::default().ledger().get().protocol_version,
        sequence_number: ledger[1].parse().unwrap(),
        timestamp: ledger[2].parse().unwrap(),
        network_id: MAINNET,
        base_reserve: 5_000_000,
        min_persistent_entry_ttl: 2_073_600,
        min_temp_entry_ttl: 17_280,
        max_entry_ttl: 3_110_400,
        ledger_entries,
    })
}

struct Real<'a> {
    w: World<'a>,
    fund: StellarAssetClient<'a>,
    /// Someone who really holds this fund.
    holder: Address,
    buyer: Address,
    door: Address,
}

/// One real fund on Ebb. The issuer has not said yes to anybody yet.
fn real<'a>(code: &str) -> Real<'a> {
    let row = rows("fund").find(|row| row[1] == code).unwrap();
    let env = main_network();
    env.mock_all_auths();
    env.cost_estimate().budget().reset_unlimited();
    let at = |id: &str| Address::from_string(&String::from_str(&env, id));
    let (fund, holder, usdc) = (at(row[2]), at(row[3]), at(rows("usdc").next().unwrap()[1]));
    let door = env.register(StingyDoor, (&usdc, 100i128));
    let w = World::on(env.clone(), &fund, &usdc, Some(door.clone()));
    let dollars = StellarAssetClient::new(&env, &usdc);
    dollars.trust(&holder);
    let buyer = Address::generate(&env);
    for who in [&door, &buyer] {
        dollars.mint(who, &units(1_000));
    }
    Real { w, fund: StellarAssetClient::new(&env, &fund), holder, buyer, door }
}

impl Real<'_> {
    /// The issuer accepts Ebb, the buyer and its own redemption address, as it would any investor.
    fn approve(&self) {
        for who in [&self.w.book.address, &self.buyer, &self.door] {
            self.fund.set_authorized(who, &true);
        }
    }

    fn leave(&self, shares: i128) -> Result<ebb_book::Placed, Error> {
        said(self.w.book.try_place_ask(&self.holder, &self.fund.address, &shares, &MONDAY, &true, &self.w.allow(shares)))
    }

    fn cash_in(&self, id: u64) -> Result<i128, Error> {
        said(self.w.book.try_cash_in(&self.fund.address, &id))
    }
}

fn it_is_the_real_token(code: &str) {
    let r = real(code);
    let token = TokenClient::new(&r.w.env, &r.fund.address);
    let name = std::string::ToString::to_string(&token.name());
    assert!(name.starts_with(&std::format!("{code}:G")), "{name}");
    assert!(token.balance(&r.holder) >= units(50), "a real holder with a real balance");
    assert_eq!(token.symbol(), String::from_str(&r.w.env, code));
}

/// The whole product in one order: a buyer takes 10 at once, and the fund pays for the other 20.
fn buyers_first_then_the_fund(code: &str) {
    let r = real(code);
    r.approve();
    let (shares, dollars) = r.w.holds(&r.holder);
    r.w.bid(&r.buyer, units(10), 0, 0);
    let placed = r.leave(units(30)).unwrap();
    assert_eq!((placed.shares, placed.resting), (units(10), units(20)));
    r.w.at(MONDAY);
    assert_eq!(r.cash_in(placed.id), Ok(units(20)));
    assert_eq!(r.w.holds(&r.holder), (shares - units(30), dollars + units(30) - UNIT / 1_000));
    assert_eq!(r.w.holds(&r.buyer), (units(10), units(990)));
    assert_eq!(r.w.ebb_holds(), (0, 0));
}

fn a_firm_buys_at_a_discount(code: &str) {
    let r = real(code);
    r.approve();
    let (shares, dollars) = r.w.holds(&r.holder);
    r.w.bid(&r.buyer, units(100), 10, 0);
    let sale = r.w.try_exit(&r.holder, units(50), units(49)).unwrap();
    assert_eq!(sale.out, units(50) * 9_989 / 10_000, "0.1% for the buyer and 0.01% for Ebb");
    assert_eq!(r.w.holds(&r.holder), (shares - units(50), dollars + sale.out));
    assert_eq!(r.w.ebb_holds(), (0, 0));
}

/// All of these issuers can freeze an account. Ebb must not become a way around it.
fn a_frozen_holder_cannot_leave_through_ebb(code: &str) {
    let r = real(code);
    r.approve();
    let id = r.leave(units(30)).unwrap().id;
    r.fund.set_authorized(&r.holder, &false);
    let before = r.w.holds(&r.holder);
    r.w.bid(&r.buyer, units(10), 0, 0);
    assert_eq!(r.w.try_exit(&r.holder, units(10), 0).map(|_| ()), Err(Error::NotEligible));
    r.w.at(MONDAY);
    assert_eq!(r.cash_in(id), Err(Error::NotFunded));
    assert_eq!(r.w.holds(&r.holder), before);
}

/// BENJI lets nobody in without the issuer. The others are open until the issuer says no.
fn a_stranger_needs_the_issuer_exactly_where_it_says_so(code: &str) {
    let r = real(code);
    let stranger = Address::generate(&r.w.env);
    StellarAssetClient::new(&r.w.env, &r.w.usdc.address).mint(&stranger, &units(10));
    let bid = r.w.try_bid(&stranger, units(10), 0, 0).map(|_| ());
    assert_eq!(bid, if code == "BENJI" { Err(Error::NotEligible) } else { Ok(()) });
}

macro_rules! every_real_fund {
    ($($run:ident)*) => {
        $(mod $run {
            use super::$run as run;
            #[test]
            fn benji() { run("BENJI") }
            #[test]
            fn usdy() { run("USDY") }
            #[test]
            fn ustry() { run("USTRY") }
            #[test]
            fn cetes() { run("CETES") }
            #[test]
            fn tesouro() { run("TESOURO") }
            #[test]
            fn ktb() { run("KTB") }
            #[test]
            fn gilts() { run("GILTS") }
            #[test]
            fn eurob() { run("EUROB") }
        })*
    };
}

every_real_fund! {
    it_is_the_real_token
    buyers_first_then_the_fund
    a_firm_buys_at_a_discount
    a_frozen_holder_cannot_leave_through_ebb
    a_stranger_needs_the_issuer_exactly_where_it_says_so
}

#[test]
fn benji_does_not_move_before_its_issuer_accepts_ebb() {
    let r = real("BENJI");
    r.fund.set_authorized(&r.buyer, &true);
    let before = r.w.holds(&r.holder);
    r.w.bid(&r.buyer, units(100), 0, 0);
    let expires = SATURDAY + 60;
    assert!(r.w.book.try_exit(&r.holder, &r.fund.address, &units(50), &0, &expires, &plain(&r.holder)).is_err());
    assert_eq!(r.w.holds(&r.holder), before);
    assert_eq!(r.w.usdc.balance(&r.buyer), units(1_000));
}
