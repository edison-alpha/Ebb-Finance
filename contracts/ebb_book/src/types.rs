use soroban_sdk::{contractevent, contracttype, Address, Env, Vec};

#[contracttype]
pub(crate) enum Key {
    Config,
    NextId,
    /// The standing orders of one fund.
    Book(Address),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    pub admin: Address,
    pub guard: Address,
    pub usdc: Address,
    pub treasury: Address,
    /// Smallest order, in USDC or in shares.
    pub min_order: i128,
}

/// The token allowance to set while placing an order. The caller works it out, because it has
/// to cover all of their standing orders and must not change between signing and running.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Allow {
    pub amount: i128,
    /// Last ledger the allowance is good for.
    pub until: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Bid {
    pub id: u64,
    pub owner: Address,
    /// USDC still to spend.
    pub left: i128,
    pub base_bps: u32,
    pub rate_bps: u32,
    pub expires_at: u64,
}

impl Bid {
    pub fn at_nav(&self) -> bool {
        self.base_bps == 0 && self.rate_bps == 0
    }
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Ask {
    pub id: u64,
    pub owner: Address,
    /// Shares still to sell.
    pub left: i128,
    pub expires_at: u64,
    /// Whatever no buyer took by `expires_at` goes back to the fund.
    pub to_fund: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Orders {
    /// Where the fund takes shares back, if Ebb can reach it.
    pub door: Option<Address>,
    pub bids: Vec<Bid>,
    pub asks: Vec<Ask>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct BidView {
    pub bid: Bid,
    pub usable: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AskView {
    pub ask: Ask,
    pub usable: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Book {
    pub bids: Vec<BidView>,
    pub asks: Vec<AskView>,
}

/// What happened when an order was placed.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Placed {
    /// 0 when nothing was left to wait.
    pub id: u64,
    pub shares: i128,
    /// What a buyer paid, or what a seller received after the fee.
    pub usdc: i128,
    pub resting: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Fill {
    pub bid: u64,
    pub buyer: Address,
    pub shares: i128,
    pub usdc: i128,
    pub discount: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Quote {
    /// The sale's number, or 0 while it is only a quote.
    pub id: u64,
    pub shares: i128,
    /// What the filled shares are worth at the fund's price.
    pub gross: i128,
    /// The part of `gross` sold without a discount.
    pub crossed: i128,
    pub fee: i128,
    /// What the seller receives.
    pub out: i128,
    /// Shares nobody is bidding for.
    pub short: i128,
    pub fills: Vec<Fill>,
    pub nav: i128,
    pub wait: u64,
    pub at: u64,
}

#[contractevent]
pub struct Sold {
    #[topic]
    pub fund: Address,
    #[topic]
    pub seller: Address,
    pub id: u64,
    pub shares: i128,
    pub gross: i128,
    pub fee: i128,
    pub usdc: i128,
}

#[contractevent]
pub struct Filled {
    #[topic]
    pub fund: Address,
    #[topic]
    pub buyer: Address,
    pub bid: u64,
    pub seller: Address,
    pub shares: i128,
    pub usdc: i128,
    pub discount: i128,
}

#[contractevent(topics = ["placed"])]
pub struct PlacedEvent {
    #[topic]
    pub fund: Address,
    #[topic]
    pub owner: Address,
    pub id: u64,
    pub buy: bool,
    pub amount: i128,
    pub base_bps: u32,
    pub rate_bps: u32,
    pub expires_at: u64,
}

impl PlacedEvent {
    pub fn bid(env: &Env, fund: &Address, b: &Bid) {
        let (fund, owner) = (fund.clone(), b.owner.clone());
        let (base_bps, rate_bps) = (b.base_bps, b.rate_bps);
        PlacedEvent { fund, owner, id: b.id, buy: true, amount: b.left, base_bps, rate_bps, expires_at: b.expires_at }.publish(env);
    }

    pub fn ask(env: &Env, fund: &Address, a: &Ask) {
        let (fund, owner) = (fund.clone(), a.owner.clone());
        PlacedEvent { fund, owner, id: a.id, buy: false, amount: a.left, base_bps: 0, rate_bps: 0, expires_at: a.expires_at }.publish(env);
    }
}

/// The fund itself paid for what was left of an order.
#[contractevent]
pub struct CashedIn {
    #[topic]
    pub fund: Address,
    #[topic]
    pub owner: Address,
    pub id: u64,
    pub shares: i128,
    pub usdc: i128,
}

#[contractevent]
pub struct Closed {
    #[topic]
    pub fund: Address,
    #[topic]
    pub owner: Address,
    pub id: u64,
}
