#![no_std]
//! What the contracts share: numbers, errors and the calls they make to each other.
use soroban_sdk::{contractclient, contracterror, contracttype, Address, BytesN, Env};

/// Tokens and prices both carry 7 decimals.
pub const UNIT: i128 = 10_000_000;
/// A discount of 100%. One basis point is `ONE / 10_000`.
pub const ONE: i128 = 10_000_000_000;
pub const YEAR: i128 = 365 * 86_400;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    NotRegistered = 100,
    NotFound = 102,
    NotEligible = 103,
    NavStale = 200,
    NavStep = 201,
    NavDisagree = 202,
    NavOrder = 203,
    BadSignature = 204,
    QuoteExpired = 300,
    Slippage = 301,
    NotFunded = 302,
    NoLiquidity = 303,
    BookFull = 304,
    NotAtNav = 305,
    StillGood = 306,
    TooManyOrders = 307,
    /// The fund did not take the shares back, or paid too little for them.
    FundRefused = 308,
    BadInput = 400,
    BalanceChanged = 500,
}

/// When the issuer works. Seconds count from local midnight; bit 0 of `days` is Monday.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Hours {
    pub open: u32,
    pub close: u32,
    pub offset: i32,
    pub days: u32,
    /// Seconds between taking a redemption and paying it.
    pub settle: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct NavReport {
    pub seq: u64,
    pub as_of: u64,
}

/// One price source: its Ed25519 key, and the SHA-256 of its ML-DSA-65 key.
/// The full key is 1,952 bytes, so it travels with each signature and only its hash is kept.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct NavSigner {
    pub key: BytesN<32>,
    pub pq_hash: BytesN<32>,
}

/// Both signatures cover the same message. Neither counts without the other.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct NavSig {
    pub signer: BytesN<32>,
    pub price: i128,
    pub sig: BytesN<64>,
    pub pq_key: BytesN<1952>,
    pub pq_sig: BytesN<3309>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct NavReading {
    pub price: i128,
    pub seq: u64,
    pub as_of: u64,
    pub valid_until: u64,
}

/// What a sale would fetch right now from buyers who ask for no more than a given discount.
/// Orders are promises, so this holds for the ledger it was read in and no longer.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Depth {
    /// The shares it was asked about.
    pub shares: i128,
    /// How many of them would be sold.
    pub sellable: i128,
    /// USDC from buyers at the full price.
    pub at_nav: i128,
    /// USDC from buyers who ask for a discount.
    pub discounted: i128,
    /// What the seller would receive, after Ebb's fee.
    pub out: i128,
    pub nav: i128,
    /// Seconds until the fund itself would pay.
    pub wait: u64,
}

/// Where a fund takes shares back. Before it returns, it takes the shares from `holder` and pays them.
#[contractclient(name = "DoorClient")]
pub trait Door {
    fn redeem(env: Env, holder: Address, fund: Address, shares: i128) -> Result<i128, Error>;
}

#[contractclient(name = "GuardClient")]
pub trait Guard {
    fn nav(env: Env, fund: Address) -> Result<NavReading, Error>;
    fn payout_wait(env: Env, fund: Address) -> Result<u64, Error>;
}
