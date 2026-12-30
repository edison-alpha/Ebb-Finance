use crate::setup::*;
use ebb_types::{Error, Hours, NavReport, NavSig, UNIT};
use ed25519_dalek::SigningKey;
use soroban_sdk::{vec, xdr::ToXdr};

const DAY: u64 = 24 * HOUR;

#[test]
fn a_friday_price_lasts_until_monday_evening() {
    let w = world();
    let nav = w.guard.nav(&w.lxf.address);
    assert_eq!((nav.price, nav.valid_until), (UNIT, FRIDAY_CLOSE + 3 * DAY + 2 * HOUR));
    w.at(nav.valid_until);
    assert!(w.guard.try_nav(&w.lxf.address).is_ok());
    w.at(nav.valid_until + 1);
    assert_eq!(said(w.guard.try_nav(&w.lxf.address)), Err(Error::NavStale));
}

#[test]
fn no_price_outlives_four_days() {
    let w = world();
    // A fund that publishes on Fridays only.
    let weekly = Hours { days: 0b10000, ..WIB_OFFICE };
    w.guard.add_fund(&w.lxf.address, &w.signers(), &weekly);
    assert_eq!(w.guard.nav(&w.lxf.address).valid_until, FRIDAY_CLOSE + 96 * HOUR);
}

#[test]
fn the_wait_follows_the_issuers_week() {
    let w = world();
    let wait = |time: u64| {
        w.at(time);
        w.guard.payout_wait(&w.lxf.address)
    };
    assert_eq!(wait(FRIDAY_CLOSE - 1), DAY);
    assert_eq!(wait(FRIDAY_CLOSE), 64 * HOUR + DAY);
    assert_eq!(wait(SATURDAY), 55 * HOUR + DAY);
    assert_eq!(wait(MONDAY), HOUR + DAY);
    assert_eq!(wait(MONDAY + HOUR), DAY);
    // Monday evening, with Tuesday to look forward to.
    assert_eq!(wait(FRIDAY_CLOSE + 3 * DAY), 16 * HOUR + DAY);
}

#[test]
fn takes_the_median() {
    let w = world();
    w.report(2, SATURDAY, [UNIT + 3, UNIT + 1, UNIT + 9]).unwrap();
    assert_eq!(w.guard.nav(&w.lxf.address).price, UNIT + 3);
}

#[test]
fn two_signers_are_enough_and_one_is_not() {
    let w = world();
    let fund = &w.lxf.address;
    let report = NavReport { seq: 2, as_of: SATURDAY };
    let (a, b) = (w.sign(&w.keys[0], 2, SATURDAY, UNIT), w.sign(&w.keys[1], 2, SATURDAY, UNIT + 4));
    assert_eq!(said(w.guard.try_submit_nav(fund, &report, &vec![&w.env, a.clone()])), Err(Error::BadSignature));
    assert_eq!(said(w.guard.try_submit_nav(fund, &report, &vec![&w.env, a.clone(), a.clone()])), Err(Error::BadSignature));
    w.guard.submit_nav(fund, &report, &vec![&w.env, a, b]);
    assert_eq!(w.guard.nav(fund).price, UNIT + 2);
}

#[test]
fn refuses_strangers_and_altered_prices() {
    let w = world();
    let fund = &w.lxf.address;
    let report = NavReport { seq: 2, as_of: SATURDAY };
    let good = w.sign(&w.keys[0], 2, SATURDAY, UNIT);
    let stranger = w.sign(&SigningKey::from_bytes(&[9; 32]), 2, SATURDAY, UNIT);
    assert_eq!(said(w.guard.try_submit_nav(fund, &report, &vec![&w.env, good.clone(), stranger])), Err(Error::BadSignature));
    // The network itself stops a signature that does not fit its message.
    let mut altered = w.sign(&w.keys[1], 2, SATURDAY, UNIT);
    altered.price += 1;
    assert!(w.guard.try_submit_nav(fund, &report, &vec![&w.env, good, altered]).is_err());
    assert_eq!(w.guard.nav(fund).seq, 1);
}

#[test]
fn a_forged_ed25519_signature_is_not_enough() {
    let w = world();
    let fund = &w.lxf.address;
    let report = NavReport { seq: 2, as_of: SATURDAY };
    let (good, real) = (w.sign(&w.keys[0], 2, SATURDAY, UNIT), w.sign(&w.keys[1], 2, SATURDAY, UNIT));
    let send = |sig: NavSig| w.guard.try_submit_nav(fund, &report, &vec![&w.env, good.clone(), sig]);

    // The attacker holds the Ed25519 key, but only an ML-DSA key of their own.
    let thief = w.sign(&SigningKey::from_bytes(&[9; 32]), 2, SATURDAY, UNIT);
    let own_key = NavSig { pq_key: thief.pq_key, pq_sig: thief.pq_sig.clone(), ..real.clone() };
    assert_eq!(said(send(own_key)), Err(Error::BadSignature));
    // Naming the right ML-DSA key does not help without its signature.
    assert!(send(NavSig { pq_sig: thief.pq_sig, ..real.clone() }).is_err());
    // An older signature by the right key fails too, and so does one made for another purpose.
    let older = w.sign(&w.keys[1], 1, FRIDAY_CLOSE, UNIT);
    assert!(send(NavSig { pq_sig: older.pq_sig, ..real.clone() }).is_err());
    let message = (w.env.ledger().network_id(), w.guard.address.clone(), fund.clone(), 2u64, SATURDAY, UNIT).to_xdr(&w.env);
    let bytes: std::vec::Vec<u8> = message.iter().collect();
    assert!(send(NavSig { pq_sig: w.pq_sign(&w.keys[1], &bytes, b""), ..real.clone() }).is_err());
    // The other way round: a good ML-DSA signature does not excuse a bad Ed25519 one.
    assert!(send(NavSig { sig: older.sig, ..real.clone() }).is_err());

    assert_eq!(w.guard.nav(fund).seq, 1);
    assert!(send(real).is_ok());
    assert_eq!(w.guard.nav(fund).seq, 2);
}

#[test]
fn a_source_can_move_to_new_keys() {
    let w = world();
    let fund = &w.lxf.address;
    let fresh = SigningKey::from_bytes(&[7; 32]);
    let mut signers = w.signers();
    signers.set(1, w.signer(&fresh));
    w.guard.add_fund(fund, &signers, &WIB_OFFICE);
    let report = NavReport { seq: 2, as_of: SATURDAY };
    let a = w.sign(&w.keys[0], 2, SATURDAY, UNIT);
    let old = w.sign(&w.keys[1], 2, SATURDAY, UNIT);
    assert_eq!(said(w.guard.try_submit_nav(fund, &report, &vec![&w.env, a.clone(), old])), Err(Error::BadSignature));
    w.guard.submit_nav(fund, &report, &vec![&w.env, a, w.sign(&fresh, 2, SATURDAY, UNIT)]);
}

#[test]
fn two_sources_cannot_share_a_key() {
    let w = world();
    for part in 0..2 {
        let mut signers = w.signers();
        let (a, mut b) = (signers.get(0).unwrap(), signers.get(1).unwrap());
        if part == 0 { b.key = a.key } else { b.pq_hash = a.pq_hash }
        signers.set(1, b);
        assert_eq!(said(w.guard.try_add_fund(&w.lxf.address, &signers, &WIB_OFFICE)), Err(Error::BadInput));
    }
}

#[test]
fn refuses_unsafe_prices() {
    let w = world();
    assert_eq!(w.report(2, SATURDAY, [UNIT, UNIT, UNIT * 102 / 100]), Err(Error::NavDisagree));
    assert_eq!(w.report(2, SATURDAY, [UNIT * 1021 / 1000; 3]), Err(Error::NavStep));
    assert_eq!(w.report(2, SATURDAY, [UNIT * 979 / 1000; 3]), Err(Error::NavStep));
    assert_eq!(w.report(2, SATURDAY, [UNIT * 102 / 100; 3]), Ok(()));
}

#[test]
fn reports_only_move_forward() {
    let w = world();
    assert_eq!(w.report(1, SATURDAY, [UNIT; 3]), Err(Error::NavOrder));
    assert_eq!(w.report(2, FRIDAY_CLOSE - 1, [UNIT; 3]), Err(Error::NavOrder));
    assert_eq!(w.report(2, SATURDAY + 1, [UNIT; 3]), Err(Error::NavOrder));
}

#[test]
fn unknown_funds_and_impossible_hours() {
    let w = world();
    let other = &w.usdc.address;
    assert_eq!(said(w.guard.try_nav(other)), Err(Error::NotRegistered));
    assert_eq!(said(w.guard.try_payout_wait(other)), Err(Error::NotRegistered));
    let never = Hours { days: 0, ..WIB_OFFICE };
    assert_eq!(said(w.guard.try_add_fund(other, &w.signers(), &never)), Err(Error::BadInput));
}
