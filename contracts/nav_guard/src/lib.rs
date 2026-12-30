#![no_std]
//! The fund's price and opening hours. A price is refused once it is late.
//! Every price source signs twice, with Ed25519 and with ML-DSA-65, so a quantum computer
//! that forges the first kind of signature still cannot set a price.
use ebb_types::{Error, Hours, NavReading, NavReport, NavSig, NavSigner};
use soroban_sdk::{contract, contractevent, contractimpl, contracttype, xdr::ToXdr, Address, Bytes, BytesN, Env, Vec};

const DAY: u64 = 86_400;
const GRACE: u64 = 2 * 3_600;
const MAX_AGE: u64 = 96 * 3_600;
const MIN_SIGNERS: u32 = 2;
const TTL: u32 = 17_280 * 60;
/// Keeps an ML-DSA signature made for a price from counting anywhere else.
const PQ_CONTEXT: &[u8] = b"ebb-nav-v1";

#[contracttype]
enum Key {
    Admin,
    Fund(Address),
    Nav(Address),
}

#[contracttype]
pub struct FundInfo {
    pub signers: Vec<NavSigner>,
    pub hours: Hours,
}

#[contracttype]
struct Last {
    price: i128,
    seq: u64,
    as_of: u64,
}

#[contractevent]
pub struct NavSet {
    #[topic]
    pub fund: Address,
    pub seq: u64,
    pub price: i128,
    pub as_of: u64,
}

#[contract]
pub struct NavGuard;

#[contractimpl]
impl NavGuard {
    pub fn __constructor(env: Env, admin: Address) {
        env.storage().instance().set(&Key::Admin, &admin);
    }

    /// Calling it again replaces the keys, so a price source can move to new ones.
    pub fn add_fund(env: Env, fund: Address, signers: Vec<NavSigner>, hours: Hours) -> Result<(), Error> {
        let admin: Address = env.storage().instance().get(&Key::Admin).unwrap();
        admin.require_auth();
        let sane = hours.open < hours.close
            && hours.close as u64 <= DAY
            && hours.days & 0x7f != 0
            && hours.offset.unsigned_abs() as u64 <= DAY;
        if !sane || signers.len() < MIN_SIGNERS || repeats(&env, signers.iter().map(|s| s.key)) || repeats(&env, signers.iter().map(|s| s.pq_hash)) {
            return Err(Error::BadInput);
        }
        env.storage().persistent().set(&Key::Fund(fund), &FundInfo { signers, hours });
        Ok(())
    }

    /// Anyone may deliver a report. What counts is who signed it.
    pub fn submit_nav(env: Env, fund: Address, report: NavReport, sigs: Vec<NavSig>) -> Result<(), Error> {
        let info = info(&env, &fund)?;
        let last: Option<Last> = env.storage().persistent().get(&Key::Nav(fund.clone()));
        if report.as_of > env.ledger().timestamp() {
            return Err(Error::NavOrder);
        }
        if let Some(l) = &last {
            if report.seq <= l.seq || report.as_of < l.as_of {
                return Err(Error::NavOrder);
            }
        }

        let context = Bytes::from_slice(&env, PQ_CONTEXT);
        for s in sigs.iter() {
            let known = NavSigner { key: s.signer.clone(), pq_hash: env.crypto().sha256(s.pq_key.as_ref()).to_bytes() };
            if !info.signers.contains(&known) || s.price <= 0 {
                return Err(Error::BadSignature);
            }
            let message = (
                env.ledger().network_id(),
                env.current_contract_address(),
                fund.clone(),
                report.seq,
                report.as_of,
                s.price,
            )
                .to_xdr(&env);
            env.crypto().ed25519_verify(&s.signer, &message, &s.sig);
            env.crypto().ml_dsa_65_verify(&s.pq_key, &message, &s.pq_sig, &context);
        }
        if sigs.len() < MIN_SIGNERS || repeats(&env, sigs.iter().map(|s| s.signer)) {
            return Err(Error::BadSignature);
        }

        let price = median(&sigs);
        if sigs.iter().any(|s| (s.price - price).abs() * 100 > price) {
            return Err(Error::NavDisagree);
        }
        if let Some(l) = &last {
            if (price - l.price).abs() * 50 > l.price {
                return Err(Error::NavStep);
            }
        }

        let next = Last { price, seq: report.seq, as_of: report.as_of };
        env.storage().persistent().set(&Key::Nav(fund.clone()), &next);
        for key in [Key::Fund(fund.clone()), Key::Nav(fund.clone())] {
            env.storage().persistent().extend_ttl(&key, TTL / 2, TTL);
        }
        env.storage().instance().extend_ttl(TTL / 2, TTL);
        NavSet { fund, seq: next.seq, price, as_of: next.as_of }.publish(&env);
        Ok(())
    }

    /// The last price, as long as the next one is not overdue.
    pub fn nav(env: Env, fund: Address) -> Result<NavReading, Error> {
        let info = info(&env, &fund)?;
        let last: Last = env.storage().persistent().get(&Key::Nav(fund)).ok_or(Error::NavStale)?;
        let due = next(&info.hours, last.as_of, info.hours.close) + GRACE;
        let valid_until = due.min(last.as_of + MAX_AGE);
        if env.ledger().timestamp() > valid_until {
            return Err(Error::NavStale);
        }
        Ok(NavReading { price: last.price, seq: last.seq, as_of: last.as_of, valid_until })
    }

    /// Seconds until the issuer would pay somebody who asks now.
    pub fn payout_wait(env: Env, fund: Address) -> Result<u64, Error> {
        let hours = info(&env, &fund)?.hours;
        let now = env.ledger().timestamp();
        let opening = next(&hours, now, hours.open);
        let closing = next(&hours, now, hours.close);
        // While the issuer is open, the next closing comes before the next opening.
        let opens_in = if closing < opening { 0 } else { opening - now };
        Ok(opens_in + hours.settle)
    }

    pub fn fund(env: Env, fund: Address) -> Result<FundInfo, Error> {
        info(&env, &fund)
    }
}

fn info(env: &Env, fund: &Address) -> Result<FundInfo, Error> {
    env.storage().persistent().get(&Key::Fund(fund.clone())).ok_or(Error::NotRegistered)
}

/// The first working day's `at` o'clock strictly after `from`.
fn next(hours: &Hours, from: u64, at: u32) -> u64 {
    let local = from as i64 + hours.offset as i64;
    let mut day = local.div_euclid(DAY as i64);
    loop {
        // Day 0 of the epoch was a Thursday.
        let weekday = (day + 3).rem_euclid(7);
        let when = day * DAY as i64 + at as i64;
        if (hours.days >> weekday) & 1 == 1 && when > local {
            return (when - hours.offset as i64) as u64;
        }
        day += 1;
    }
}

fn repeats(env: &Env, keys: impl Iterator<Item = BytesN<32>>) -> bool {
    let keys = Vec::from_iter(env, keys);
    keys.iter().enumerate().any(|(i, k)| keys.first_index_of(&k) != Some(i as u32))
}

/// The middle price, or the mean of the middle two.
fn median(sigs: &Vec<NavSig>) -> i128 {
    let rank = |n: u32| {
        sigs.iter()
            .map(|s| s.price)
            .find(|p| {
                let below = sigs.iter().filter(|s| s.price < *p).count() as u32;
                let same = sigs.iter().filter(|s| s.price == *p).count() as u32;
                below <= n && n < below + same
            })
            .unwrap()
    };
    let n = sigs.len();
    (rank((n - 1) / 2) + rank(n / 2)) / 2
}
