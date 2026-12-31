#![no_std]
//! Introduces people leaving a fund to people joining it.
//!
//! Orders are promises, not deposits: USDC and shares stay in their owners' wallets under a
//! token allowance, and Ebb ends every call holding exactly what it held before.
mod math;
mod settle;
mod types;

use ebb_types::{Depth, Error, GuardClient, NavReading, UNIT};
use soroban_sdk::{contract, contractimpl, token::StellarAssetClient, token::TokenClient, Address, Env, MuxedAddress, Vec};
use types::Key;

pub use math::{discount, FEE_DIVISOR};
pub use types::*;

/// Standing orders per side and fund. It bounds what one sale has to read.
pub const MAX_ORDERS: u32 = 16;
/// Buyers one sale can reach.
pub const MAX_FILLS: u32 = 4;
/// Below `MAX_FILLS`, so nobody can block a sale by filling the front of the line alone.
pub const MAX_PER_OWNER: u32 = 3;
pub const QUOTE_SECONDS: u64 = 60;
const MAX_ORDER_SECONDS: u64 = 30 * 86_400;
/// How long an order that ended keeps its place while the fund has not taken it yet.
const DOOR_SECONDS: u64 = 7 * 86_400;
const MAX_BASE_BPS: u32 = 1_000;
const MAX_RATE_BPS: u32 = 5_000;
/// Orders worth less than a cent are dropped.
const DUST: i128 = UNIT / 100;
const TTL: u32 = 17_280 * 60;

#[contract]
pub struct EbbBook;

#[contractimpl]
impl EbbBook {
    pub fn __constructor(env: Env, admin: Address, guard: Address, usdc: Address, treasury: Address, min_order: i128) {
        let config = Config { admin, guard, usdc, treasury, min_order };
        env.storage().instance().set(&Key::Config, &config);
    }

    /// Lists a fund by its token contract, with the place where it takes shares back.
    /// This is all the admin can do, and a listing never changes.
    pub fn add_fund(env: Env, fund: Address, door: Option<Address>) {
        config(&env).admin.require_auth();
        let key = Key::Book(fund);
        if !env.storage().persistent().has(&key) {
            env.storage().persistent().set(&key, &Orders { door, bids: Vec::new(&env), asks: Vec::new(&env) });
        }
    }

    /// Stands in line to buy. A bid without a discount first meets sellers already waiting.
    pub fn place_bid(
        env: Env,
        buyer: Address,
        fund: Address,
        max_usdc: i128,
        base_bps: u32,
        rate_bps: u32,
        expires_at: u64,
        allow: Allow,
    ) -> Result<Placed, Error> {
        buyer.require_auth();
        let desk = Desk::open(&env, &fund)?;
        let mut book = desk.load();
        if base_bps > MAX_BASE_BPS || rate_bps > MAX_RATE_BPS {
            return Err(Error::BadInput);
        }
        desk.check_order(&buyer, max_usdc, expires_at, &allow)?;
        if desk.usdc.balance(&buyer) < max_usdc {
            return Err(Error::NotFunded);
        }
        let before = desk.held();
        desk.usdc.approve(&buyer, &desk.me, &allow.amount, &allow.until);

        let mut bid = Bid { id: next_id(&env), owner: buyer, left: max_usdc, base_bps, rate_bps, expires_at };
        PlacedEvent::bid(&env, &fund, &bid);
        let mut placed = Placed { id: 0, shares: 0, usdc: 0, resting: 0 };
        // With no safe price nothing can be met, but the order may still wait for one.
        if let (true, Ok(nav)) = (bid.at_nav(), desk.nav()) {
            let mut met = 0;
            let mut i = 0;
            while i < book.asks.len() && met < MAX_FILLS && bid.left >= DUST {
                let mut ask = book.asks.get_unchecked(i);
                if let Some(fill) = desk.meet(nav.price, &mut ask, &mut bid, Taker::Buyer) {
                    placed.shares += fill.shares;
                    placed.usdc += fill.usdc;
                    met += 1;
                }
                if ask.left < DUST {
                    book.asks.remove_unchecked(i);
                    desk.closed(&ask.owner, ask.id);
                } else {
                    book.asks.set(i, ask);
                    i += 1;
                }
            }
        }
        if bid.left >= DUST {
            placed.id = bid.id;
            placed.resting = bid.left;
            desk.add_bid(&mut book, bid)?;
        } else {
            desk.closed(&bid.owner, bid.id);
        }
        desk.save(&book);
        desk.unchanged(before)?;
        Ok(placed)
    }

    /// Stands in line to sell at the full price, after meeting full-price buyers already waiting.
    /// With `to_fund`, what is left at `expires_at` is cashed in at the fund, see `cash_in`.
    #[allow(clippy::too_many_arguments)]
    pub fn place_ask(
        env: Env,
        seller: Address,
        fund: Address,
        shares: i128,
        expires_at: u64,
        to_fund: bool,
        allow: Allow,
    ) -> Result<Placed, Error> {
        seller.require_auth();
        let desk = Desk::open(&env, &fund)?;
        let mut book = desk.load();
        if to_fund && book.door.is_none() {
            return Err(Error::BadInput);
        }
        desk.check_order(&seller, shares, expires_at, &allow)?;
        if desk.fund.balance(&seller) < shares {
            return Err(Error::NotFunded);
        }
        let before = desk.held();
        desk.fund.approve(&seller, &desk.me, &allow.amount, &allow.until);

        let mut ask = Ask { id: next_id(&env), owner: seller, left: shares, expires_at, to_fund };
        PlacedEvent::ask(&env, &fund, &ask);
        let mut placed = Placed { id: 0, shares: 0, usdc: 0, resting: 0 };
        if let Ok(nav) = desk.nav() {
            let mut met = 0;
            let mut i = 0;
            while i < book.bids.len() && met < MAX_FILLS && ask.left >= DUST {
                let mut bid = book.bids.get_unchecked(i);
                if bid.at_nav() {
                    if let Some(fill) = desk.meet(nav.price, &mut ask, &mut bid, Taker::Seller) {
                        placed.shares += fill.shares;
                        placed.usdc += fill.usdc - fill.usdc / FEE_DIVISOR;
                        met += 1;
                    }
                }
                if bid.left < DUST {
                    book.bids.remove_unchecked(i);
                    desk.closed(&bid.owner, bid.id);
                } else {
                    book.bids.set(i, bid);
                    i += 1;
                }
            }
        }
        if ask.left >= DUST {
            placed.id = ask.id;
            placed.resting = ask.left;
            desk.add_ask(&mut book, ask)?;
        } else {
            desk.closed(&ask.owner, ask.id);
        }
        desk.save(&book);
        desk.unchanged(before)?;
        Ok(placed)
    }

    pub fn cancel_bid(env: Env, buyer: Address, fund: Address, bid_id: u64) -> Result<(), Error> {
        buyer.require_auth();
        let desk = Desk::open(&env, &fund)?;
        let mut book = desk.load();
        let i = find_bid(&book, bid_id)?;
        if book.bids.get_unchecked(i).owner != buyer {
            return Err(Error::NotFound);
        }
        book.bids.remove_unchecked(i);
        desk.closed(&buyer, bid_id);
        desk.save(&book);
        Ok(())
    }

    pub fn cancel_ask(env: Env, seller: Address, fund: Address, ask_id: u64) -> Result<(), Error> {
        seller.require_auth();
        let desk = Desk::open(&env, &fund)?;
        let mut book = desk.load();
        let i = find_ask(&book, ask_id)?;
        if book.asks.get_unchecked(i).owner != seller {
            return Err(Error::NotFound);
        }
        book.asks.remove_unchecked(i);
        desk.closed(&seller, ask_id);
        desk.save(&book);
        Ok(())
    }

    /// Introduces two standing orders at the full price. Anyone may call it, because neither
    /// side can come out worse than it asked for. Returns what the seller received.
    pub fn cross(env: Env, fund: Address, ask_id: u64, bid_id: u64) -> Result<i128, Error> {
        let desk = Desk::open(&env, &fund)?;
        let mut book = desk.load();
        let (a, b) = (find_ask(&book, ask_id)?, find_bid(&book, bid_id)?);
        let (mut ask, mut bid) = (book.asks.get_unchecked(a), book.bids.get_unchecked(b));
        if !bid.at_nav() {
            return Err(Error::NotAtNav);
        }
        let nav = desk.nav()?;
        let before = desk.held();
        let fill = desk.meet(nav.price, &mut ask, &mut bid, Taker::Buyer).ok_or(Error::NotFunded)?;
        if ask.left < DUST {
            book.asks.remove_unchecked(a);
            desk.closed(&ask.owner, ask.id);
        } else {
            book.asks.set(a, ask);
        }
        if bid.left < DUST {
            book.bids.remove_unchecked(b);
            desk.closed(&bid.owner, bid.id);
        } else {
            book.bids.set(b, bid);
        }
        desk.save(&book);
        desk.unchanged(before)?;
        Ok(fill.usdc - fill.usdc / FEE_DIVISOR)
    }

    /// Takes what no buyer wanted back to the fund and pays the seller, without a fee for Ebb.
    /// Anyone may call it once the order has ended: the seller asked for this when placing it.
    pub fn cash_in(env: Env, fund: Address, ask_id: u64) -> Result<i128, Error> {
        let desk = Desk::open(&env, &fund)?;
        let mut book = desk.load();
        let i = find_ask(&book, ask_id)?;
        let ask = book.asks.get_unchecked(i);
        let door = book.door.clone().filter(|_| ask.to_fund).ok_or(Error::BadInput)?;
        if ask.expires_at > env.ledger().timestamp() {
            return Err(Error::StillGood);
        }
        let shares = desk.deliverable(&ask);
        if shares < DUST {
            return Err(Error::NotFunded);
        }
        let nav = desk.nav()?;
        let before = desk.held();
        let usdc = desk.redeem(&door, &ask, shares, nav.price)?;
        book.asks.remove_unchecked(i);
        desk.closed(&ask.owner, ask_id);
        desk.save(&book);
        desk.unchanged(before)?;
        Ok(usdc)
    }

    /// Clears a bid that ended or has no money behind it. Anyone may call it.
    pub fn prune_bid(env: Env, fund: Address, bid_id: u64) -> Result<(), Error> {
        let desk = Desk::open(&env, &fund)?;
        let mut book = desk.load();
        let i = find_bid(&book, bid_id)?;
        let bid = book.bids.get_unchecked(i);
        if desk.usable_bid(&bid) >= DUST {
            return Err(Error::StillGood);
        }
        book.bids.remove_unchecked(i);
        desk.closed(&bid.owner, bid_id);
        desk.save(&book);
        Ok(())
    }

    pub fn prune_ask(env: Env, fund: Address, ask_id: u64) -> Result<(), Error> {
        let desk = Desk::open(&env, &fund)?;
        let mut book = desk.load();
        let i = find_ask(&book, ask_id)?;
        let ask = book.asks.get_unchecked(i);
        let wanted = if desk.for_fund(&ask) { desk.deliverable(&ask) } else { desk.usable_ask(&ask) };
        if wanted >= DUST {
            return Err(Error::StillGood);
        }
        book.asks.remove_unchecked(i);
        desk.closed(&ask.owner, ask_id);
        desk.save(&book);
        Ok(())
    }

    /// What a sale would pay right now. `short` is what nobody is bidding for.
    pub fn quote(env: Env, fund: Address, shares: i128, seller: Option<Address>) -> Result<Quote, Error> {
        if shares <= 0 {
            return Err(Error::BadInput);
        }
        let desk = Desk::open(&env, &fund)?;
        let mut book = desk.load();
        desk.fill(&mut book, shares, seller.as_ref(), u32::MAX, false)
    }

    /// What `shares` would fetch right now, counting only buyers who ask for at most `max_discount_bps`
    /// off the full price. It reaches as many buyers as one sale does, so `exit` can really do this.
    pub fn depth(env: Env, fund: Address, shares: i128, max_discount_bps: u32) -> Result<Depth, Error> {
        if shares <= 0 {
            return Err(Error::BadInput);
        }
        let desk = Desk::open(&env, &fund)?;
        let mut book = desk.load();
        let q = desk.fill(&mut book, shares, None, max_discount_bps, false)?;
        Ok(Depth {
            shares,
            sellable: shares - q.short,
            at_nav: q.crossed,
            discounted: q.out + q.fee - q.crossed,
            out: q.out,
            nav: q.nav,
            wait: q.wait,
        })
    }

    /// Sells every share now, cheapest buyers first, or changes nothing.
    pub fn exit(
        env: Env,
        seller: Address,
        fund: Address,
        shares: i128,
        min_usdc_out: i128,
        expires_at: u64,
        to: MuxedAddress,
    ) -> Result<Quote, Error> {
        seller.require_auth();
        if shares <= 0 || min_usdc_out < 0 {
            return Err(Error::BadInput);
        }
        let desk = Desk::open(&env, &fund)?;
        let now = env.ledger().timestamp();
        if expires_at < now || expires_at > now + QUOTE_SECONDS {
            return Err(Error::QuoteExpired);
        }
        if !allowed(&desk.fund_admin, &seller) {
            return Err(Error::NotEligible);
        }
        let mut book = desk.load();
        let before = desk.held();
        desk.fund.transfer(&seller, &desk.me, &shares);
        let mut sale = desk.fill(&mut book, shares, Some(&seller), u32::MAX, true)?;
        if sale.short > 0 {
            return Err(Error::NoLiquidity);
        }
        if sale.out < min_usdc_out {
            return Err(Error::Slippage);
        }
        desk.usdc.transfer(&desk.me, &to, &sale.out);
        if sale.fee > 0 {
            desk.usdc.transfer(&desk.me, &desk.config.treasury, &sale.fee);
        }
        sale.id = next_id(&env);
        desk.sold(&seller, &sale);
        desk.save(&book);
        desk.unchanged(before)?;
        Ok(sale)
    }

    /// Every standing order, with what its owner can still pay or deliver.
    pub fn book(env: Env, fund: Address) -> Result<Book, Error> {
        let desk = Desk::open(&env, &fund)?;
        let orders = desk.load();
        let mut book = Book { bids: Vec::new(&env), asks: Vec::new(&env) };
        for bid in orders.bids.iter() {
            let usable = desk.usable_bid(&bid);
            book.bids.push_back(BidView { bid, usable });
        }
        for ask in orders.asks.iter() {
            let usable = desk.usable_ask(&ask);
            book.asks.push_back(AskView { ask, usable });
        }
        Ok(book)
    }

    pub fn config(env: Env) -> Config {
        config(&env)
    }
}

/// Which side is calling. The other side's wallet may refuse a transfer without failing the call.
#[derive(Clone, Copy, PartialEq)]
enum Taker {
    Buyer,
    Seller,
}

/// One fund's side of the contract, with the clients every call needs.
struct Desk<'a> {
    env: &'a Env,
    me: Address,
    config: Config,
    fund: TokenClient<'a>,
    fund_admin: StellarAssetClient<'a>,
    usdc: TokenClient<'a>,
    usdc_admin: StellarAssetClient<'a>,
}

impl<'a> Desk<'a> {
    fn open(env: &'a Env, fund: &Address) -> Result<Self, Error> {
        if !env.storage().persistent().has(&Key::Book(fund.clone())) {
            return Err(Error::NotRegistered);
        }
        let config = config(env);
        Ok(Desk {
            env,
            me: env.current_contract_address(),
            fund: TokenClient::new(env, fund),
            fund_admin: StellarAssetClient::new(env, fund),
            usdc: TokenClient::new(env, &config.usdc),
            usdc_admin: StellarAssetClient::new(env, &config.usdc),
            config,
        })
    }

    fn load(&self) -> Orders {
        self.env.storage().persistent().get(&Key::Book(self.fund.address.clone())).unwrap()
    }

    fn save(&self, book: &Orders) {
        let key = Key::Book(self.fund.address.clone());
        let store = self.env.storage();
        store.persistent().set(&key, book);
        store.persistent().extend_ttl(&key, TTL / 2, TTL);
        store.instance().extend_ttl(TTL / 2, TTL);
    }

    fn nav(&self) -> Result<NavReading, Error> {
        match GuardClient::new(self.env, &self.config.guard).try_nav(&self.fund.address) {
            Ok(Ok(nav)) => Ok(nav),
            Err(Ok(e)) => Err(e),
            _ => Err(Error::NavStale),
        }
    }

    fn check_order(&self, owner: &Address, amount: i128, expires_at: u64, allow: &Allow) -> Result<(), Error> {
        let now = self.env.ledger().timestamp();
        if amount < self.config.min_order
            || allow.amount < amount
            || expires_at <= now
            || expires_at > now + MAX_ORDER_SECONDS
        {
            return Err(Error::BadInput);
        }
        // The other token has to be able to arrive, too.
        if !allowed(&self.fund_admin, owner) || !allowed(&self.usdc_admin, owner) {
            return Err(Error::NotEligible);
        }
        Ok(())
    }

    fn add_bid(&self, book: &mut Orders, bid: Bid) -> Result<(), Error> {
        let now = self.env.ledger().timestamp();
        drop_ended(&mut book.bids, |b| b.expires_at > now, |b| self.closed(&b.owner, b.id));
        if book.bids.iter().filter(|b| b.owner == bid.owner).count() as u32 >= MAX_PER_OWNER {
            return Err(Error::TooManyOrders);
        }
        if book.bids.len() >= MAX_ORDERS {
            let wait = self.wait()?;
            let cost = |b: &Bid| discount(b.base_bps, b.rate_bps, wait);
            let (worst, at) = book.bids.iter().enumerate().map(|(i, b)| (cost(&b), i as u32)).max().unwrap();
            if cost(&bid) >= worst {
                return Err(Error::BookFull);
            }
            let out = book.bids.get_unchecked(at);
            book.bids.remove_unchecked(at);
            self.closed(&out.owner, out.id);
        }
        book.bids.push_back(bid);
        Ok(())
    }

    fn add_ask(&self, book: &mut Orders, ask: Ask) -> Result<(), Error> {
        let now = self.env.ledger().timestamp();
        drop_ended(&mut book.asks, |a| a.expires_at > now || self.for_fund(a), |a| self.closed(&a.owner, a.id));
        if book.asks.iter().filter(|a| a.owner == ask.owner).count() as u32 >= MAX_PER_OWNER {
            return Err(Error::TooManyOrders);
        }
        if book.asks.len() >= MAX_ORDERS {
            return Err(Error::BookFull);
        }
        book.asks.push_back(ask);
        Ok(())
    }

    /// The fund may still take this order, now or after it has ended.
    fn for_fund(&self, ask: &Ask) -> bool {
        ask.to_fund && ask.expires_at + DOOR_SECONDS > self.env.ledger().timestamp()
    }

    fn wait(&self) -> Result<u64, Error> {
        GuardClient::new(self.env, &self.config.guard)
            .try_payout_wait(&self.fund.address)
            .ok()
            .and_then(|w| w.ok())
            .ok_or(Error::NotRegistered)
    }
}

fn drop_ended<T>(orders: &mut Vec<T>, keep: impl Fn(&T) -> bool, dropped: impl Fn(&T))
where
    T: soroban_sdk::IntoVal<Env, soroban_sdk::Val> + soroban_sdk::TryFromVal<Env, soroban_sdk::Val>,
{
    let mut i = 0;
    while i < orders.len() {
        let order = orders.get_unchecked(i);
        if keep(&order) {
            i += 1;
        } else {
            orders.remove_unchecked(i);
            dropped(&order);
        }
    }
}

fn config(env: &Env) -> Config {
    env.storage().instance().get(&Key::Config).unwrap()
}

fn next_id(env: &Env) -> u64 {
    let id: u64 = env.storage().instance().get(&Key::NextId).unwrap_or(1);
    env.storage().instance().set(&Key::NextId, &(id + 1));
    id
}

fn find_bid(book: &Orders, id: u64) -> Result<u32, Error> {
    book.bids.iter().position(|b| b.id == id).map(|i| i as u32).ok_or(Error::NotFound)
}

fn find_ask(book: &Orders, id: u64) -> Result<u32, Error> {
    book.asks.iter().position(|a| a.id == id).map(|i| i as u32).ok_or(Error::NotFound)
}

/// The issuer's own list decides. An account without a trustline is not on it.
fn allowed(asset: &StellarAssetClient, who: &Address) -> bool {
    matches!(asset.try_authorized(who), Ok(Ok(true)))
}
