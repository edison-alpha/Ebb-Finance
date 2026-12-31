//! Everything that moves money.
use crate::math::{affordable, cost, discount, BPS, FEE_DIVISOR};
use crate::types::*;
use crate::{allowed, next_id, Desk, Taker, DUST, MAX_FILLS, MAX_ORDERS};
use ebb_types::{DoorClient, Error};
use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    symbol_short,
    token::TokenClient,
    vec, Address, IntoVal, Vec,
};

impl Desk<'_> {
    /// Ebb's own balances. They have to be the same after every call.
    pub(crate) fn held(&self) -> (i128, i128) {
        (self.usdc.balance(&self.me), self.fund.balance(&self.me))
    }

    pub(crate) fn unchanged(&self, before: (i128, i128)) -> Result<(), Error> {
        if self.held() == before {
            Ok(())
        } else {
            Err(Error::BalanceChanged)
        }
    }

    /// The least of what the order wants, what it was allowed, and what the wallet still holds.
    pub(crate) fn usable_bid(&self, bid: &Bid) -> i128 {
        let ready = bid.expires_at > self.env.ledger().timestamp()
            && allowed(&self.fund_admin, &bid.owner)
            && allowed(&self.usdc_admin, &bid.owner);
        if ready {
            self.reach(&self.usdc, &bid.owner).min(bid.left)
        } else {
            0
        }
    }

    pub(crate) fn usable_ask(&self, ask: &Ask) -> i128 {
        if ask.expires_at > self.env.ledger().timestamp() {
            self.deliverable(ask)
        } else {
            0
        }
    }

    /// The same for a seller, whether or not the order has ended.
    pub(crate) fn deliverable(&self, ask: &Ask) -> i128 {
        if allowed(&self.fund_admin, &ask.owner) && allowed(&self.usdc_admin, &ask.owner) {
            self.reach(&self.fund, &ask.owner).min(ask.left)
        } else {
            0
        }
    }

    /// Hands `shares` of an order to the fund and passes on everything it pays.
    pub(crate) fn redeem(&self, door: &Address, ask: &Ask, shares: i128, nav: i128) -> Result<i128, Error> {
        self.fund.transfer_from(&self.me, &ask.owner, &self.me, &shares);
        let before = self.usdc.balance(&self.me);
        // The fund burns the shares, which only their holder can allow. This allows exactly that.
        self.env.authorize_as_current_contract(vec![
            self.env,
            InvokerContractAuthEntry::Contract(SubContractInvocation {
                context: ContractContext {
                    contract: self.fund.address.clone(),
                    fn_name: symbol_short!("burn"),
                    args: (self.me.clone(), shares).into_val(self.env),
                },
                sub_invocations: vec![self.env],
            }),
        ]);
        match DoorClient::new(self.env, door).try_redeem(&self.me, &self.fund.address, &shares) {
            Ok(Ok(_)) => {}
            Err(Ok(e)) => return Err(e),
            _ => return Err(Error::FundRefused),
        }
        // What arrived counts, not what the fund says it paid.
        let usdc = self.usdc.balance(&self.me) - before;
        if usdc * 100 < cost(shares, nav, 0) * 99 {
            return Err(Error::FundRefused);
        }
        self.usdc.transfer(&self.me, &ask.owner, &usdc);
        CashedIn { fund: self.fund.address.clone(), owner: ask.owner.clone(), id: ask.id, shares, usdc }.publish(self.env);
        Ok(usdc)
    }

    fn reach(&self, token: &TokenClient, owner: &Address) -> i128 {
        token.allowance(owner, &self.me).min(token.balance(owner))
    }

    fn pull(&self, token: &TokenClient, from: &Address, amount: i128) -> bool {
        matches!(token.try_transfer_from(&self.me, from, &self.me, &amount), Ok(Ok(())))
    }

    fn give(&self, token: &TokenClient, to: &Address, amount: i128) -> bool {
        matches!(token.try_transfer(&self.me, to, &amount), Ok(Ok(())))
    }

    /// Fills `shares` from the cheapest bids that ask for at most `max_bps`. With `live` the money moves and the bids shrink;
    /// the shares must already be here. Without it, this only works out the numbers.
    pub(crate) fn fill(
        &self,
        book: &mut Orders,
        shares: i128,
        seller: Option<&Address>,
        max_bps: u32,
        live: bool,
    ) -> Result<Quote, Error> {
        let nav = self.nav()?.price;
        let wait = self.wait()?;
        let mut q = Quote {
            id: 0,
            shares,
            gross: 0,
            crossed: 0,
            fee: 0,
            out: 0,
            short: shares,
            fills: Vec::new(self.env),
            nav,
            wait,
            at: self.env.ledger().timestamp(),
        };

        let mut costs = [i128::MAX; MAX_ORDERS as usize];
        for (slot, bid) in costs.iter_mut().zip(book.bids.iter()) {
            let off = discount(bid.base_bps, bid.rate_bps, wait);
            if seller != Some(&bid.owner) && off <= max_bps as i128 * BPS {
                *slot = off;
            }
        }
        let mut paid = 0;
        while q.short > 0 && q.fills.len() < MAX_FILLS {
            // `min` keeps the first of equals, and bids stand in order of arrival.
            let (off, i) = costs.iter().copied().zip(0u32..).min_by_key(|(c, _)| *c).unwrap();
            if off == i128::MAX {
                break;
            }
            costs[i as usize] = i128::MAX;
            let mut bid = book.bids.get_unchecked(i);
            let part = affordable(self.usable_bid(&bid), nav, off).min(q.short);
            let pays = cost(part, nav, off);
            if pays == 0 {
                continue;
            }
            if live {
                if !self.pull(&self.usdc, &bid.owner, pays) {
                    continue;
                }
                // A wallet that cannot take the shares is passed over, not allowed to stop the sale.
                if !self.give(&self.fund, &bid.owner, part) {
                    self.usdc.transfer(&self.me, &bid.owner, &pays);
                    continue;
                }
                bid.left -= pays;
                book.bids.set(i, bid.clone());
            }
            let worth = cost(part, nav, 0);
            q.short -= part;
            q.gross += worth;
            paid += pays;
            if off == 0 {
                q.crossed += worth;
            }
            q.fills.push_back(Fill { bid: bid.id, buyer: bid.owner, shares: part, usdc: pays, discount: off });
        }
        q.fee = q.gross / FEE_DIVISOR;
        q.out = paid - q.fee;

        if live {
            let mut i = 0;
            while i < book.bids.len() {
                let bid = book.bids.get_unchecked(i);
                if bid.left < DUST {
                    book.bids.remove_unchecked(i);
                    self.closed(&bid.owner, bid.id);
                } else {
                    i += 1;
                }
            }
        }
        Ok(q)
    }

    /// Settles one seller with one buyer at the fund's price, as much as both can cover.
    /// The waiting side can only be passed over; a problem on the caller's side fails the call.
    pub(crate) fn meet(&self, nav: i128, ask: &mut Ask, bid: &mut Bid, taker: Taker) -> Option<Fill> {
        if ask.owner == bid.owner {
            return None;
        }
        let shares = affordable(self.usable_bid(bid), nav, 0).min(self.usable_ask(ask));
        let usdc = cost(shares, nav, 0);
        if usdc == 0 || !self.pull(&self.usdc, &bid.owner, usdc) {
            return None;
        }
        if !self.pull(&self.fund, &ask.owner, shares) {
            self.usdc.transfer(&self.me, &bid.owner, &usdc);
            return None;
        }
        let fee = usdc / FEE_DIVISOR;
        let out = usdc - fee;
        let delivered = match taker {
            Taker::Buyer => self.give(&self.usdc, &ask.owner, out),
            Taker::Seller => self.give(&self.fund, &bid.owner, shares),
        };
        if !delivered {
            self.usdc.transfer(&self.me, &bid.owner, &usdc);
            self.fund.transfer(&self.me, &ask.owner, &shares);
            return None;
        }
        match taker {
            Taker::Buyer => self.fund.transfer(&self.me, &bid.owner, &shares),
            Taker::Seller => self.usdc.transfer(&self.me, &ask.owner, &out),
        }
        if fee > 0 {
            self.usdc.transfer(&self.me, &self.config.treasury, &fee);
        }
        ask.left -= shares;
        bid.left -= usdc;

        let fill = Fill { bid: bid.id, buyer: bid.owner.clone(), shares, usdc, discount: 0 };
        self.sale_event(&ask.owner, next_id(self.env), shares, usdc, fee, out);
        self.fill_event(&ask.owner, &fill);
        Some(fill)
    }

    pub(crate) fn sold(&self, seller: &Address, q: &Quote) {
        self.sale_event(seller, q.id, q.shares, q.gross, q.fee, q.out);
        for fill in q.fills.iter() {
            self.fill_event(seller, &fill);
        }
    }

    fn sale_event(&self, seller: &Address, id: u64, shares: i128, gross: i128, fee: i128, usdc: i128) {
        Sold { fund: self.fund.address.clone(), seller: seller.clone(), id, shares, gross, fee, usdc }.publish(self.env);
    }

    fn fill_event(&self, seller: &Address, f: &Fill) {
        Filled {
            fund: self.fund.address.clone(),
            buyer: f.buyer.clone(),
            bid: f.bid,
            seller: seller.clone(),
            shares: f.shares,
            usdc: f.usdc,
            discount: f.discount,
        }
        .publish(self.env);
    }

    pub(crate) fn closed(&self, owner: &Address, id: u64) {
        Closed { fund: self.fund.address.clone(), owner: owner.clone(), id }.publish(self.env);
    }
}
