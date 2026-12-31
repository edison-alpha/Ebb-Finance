#![no_std]
//! DEMO. A small lending market, to show how a lender would use Ebb. It is not part of Ebb.
//!
//! It never lends more than Ebb can sell the shares for at that moment. When a loan goes bad, anyone
//! may have the shares sold through Ebb, full-price buyers first, and the debt is repaid in the same
//! transaction. The interest is absurdly high on purpose, so that a loan goes bad within minutes.
use ebb_types::{Depth, Error as EbbError, UNIT};
use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contract, contractclient, contracterror, contractevent, contractimpl, contractmeta, contracttype, panic_with_error, symbol_short,
    token::TokenClient,
    vec, Address, Env, IntoVal, Map, MuxedAddress, Symbol, TryFromVal, Val,
};

contractmeta!(key = "Description", val = "DEMO lending market with a DEMO interest rate. Test money only.");

const BPS: i128 = 10_000;
const QUOTE_SECONDS: u64 = 60;
const TTL: u32 = 17_280 * 60;

/// What Ebb itself refuses keeps Ebb's own number.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// The debt is still within the limit.
    StillHealthy = 700,
    /// More than the limit for these shares.
    OverLimit = 701,
    NotOwner = 702,
    /// The market has too little USDC to lend.
    MarketEmpty = 703,
    LoanNotFound = 704,
    /// Less than what is owed.
    TooLittle = 705,
}

#[contractclient(name = "BookClient")]
pub trait Book {
    fn depth(env: Env, fund: Address, shares: i128, max_discount_bps: u32) -> Result<Depth, EbbError>;
    #[allow(clippy::too_many_arguments)]
    fn exit(
        env: Env,
        seller: Address,
        fund: Address,
        shares: i128,
        min_usdc_out: i128,
        expires_at: u64,
        to: MuxedAddress,
    ) -> Result<Map<Symbol, Val>, EbbError>;
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    pub book: Address,
    /// The dollar Ebb's pairs trade.
    pub usdc: Address,
    /// The most to lend, as a part of what the shares are worth at the full price.
    pub ltv_bps: u32,
    /// Buyers who ask for more than this do not count, and are never sold to.
    pub max_discount_bps: u32,
    /// DEMO interest, per minute.
    pub rate_bps_per_min: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Loan {
    pub id: u64,
    pub owner: Address,
    pub fund: Address,
    /// Held by this contract until the loan ends.
    pub shares: i128,
    /// What was lent, without interest.
    pub debt: i128,
    pub opened_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Liquidated {
    pub loan: u64,
    pub shares: i128,
    pub owed: i128,
    /// What Ebb paid for the shares.
    pub out: i128,
    /// The part of the shares' worth that was sold at the full price.
    pub at_nav: i128,
    pub repaid: i128,
    pub to_owner: i128,
    /// What the sale did not cover.
    pub bad_debt: i128,
    /// The number of the sale on Ebb.
    pub sale: u64,
}

#[contracttype]
enum Key {
    Config,
    NextId,
    Loan(u64),
}

#[contractevent]
pub struct Borrowed {
    #[topic]
    pub owner: Address,
    pub loan: u64,
    pub fund: Address,
    pub shares: i128,
    pub usdc: i128,
}

#[contractevent]
pub struct Repaid {
    #[topic]
    pub owner: Address,
    pub loan: u64,
    pub usdc: i128,
}

#[contractevent(topics = ["liquidated"])]
pub struct LiquidatedEvent {
    #[topic]
    pub owner: Address,
    pub loan: u64,
    pub fund: Address,
    pub shares: i128,
    pub owed: i128,
    pub out: i128,
    pub at_nav: i128,
    pub repaid: i128,
    pub to_owner: i128,
    pub bad_debt: i128,
    pub sale: u64,
}

#[contract]
pub struct LendDemo;

#[contractimpl]
impl LendDemo {
    /// The limit has to stay below what the worst accepted sale brings, Ebb's fee of 1 basis point included.
    pub fn __constructor(env: Env, config: Config) {
        if config.ltv_bps == 0 || config.ltv_bps as i128 + config.max_discount_bps as i128 + 1 > BPS {
            panic_with_error!(&env, EbbError::BadInput);
        }
        env.storage().instance().set(&Key::Config, &config);
    }

    pub fn config(env: Env) -> Config {
        config(&env)
    }

    /// Adds USDC to lend. It cannot be taken out again: this is a demo.
    pub fn fund_market(env: Env, from: Address, amount: i128) {
        from.require_auth();
        usdc(&env).transfer(&from, env.current_contract_address(), &amount);
    }

    /// The most to lend against these shares now: a part of their worth, and never more than Ebb can sell them for.
    pub fn limit(env: Env, fund: Address, shares: i128) -> i128 {
        limit(&env, &depth(&env, &fund, shares))
    }

    /// Takes the shares and pays out the USDC. Returns the number of the loan.
    pub fn borrow(env: Env, owner: Address, fund: Address, shares: i128, amount: i128) -> Result<u64, Error> {
        owner.require_auth();
        if amount <= 0 {
            panic_with_error!(&env, EbbError::BadInput);
        }
        if amount > limit(&env, &depth(&env, &fund, shares)) {
            return Err(Error::OverLimit);
        }
        let (me, usdc) = (env.current_contract_address(), usdc(&env));
        if usdc.balance(&me) < amount {
            return Err(Error::MarketEmpty);
        }
        TokenClient::new(&env, &fund).transfer(&owner, &me, &shares);
        usdc.transfer(&me, &owner, &amount);

        let id: u64 = env.storage().instance().get(&Key::NextId).unwrap_or(1);
        env.storage().instance().set(&Key::NextId, &(id + 1));
        env.storage().instance().extend_ttl(TTL / 2, TTL);
        let loan = Loan { id, owner: owner.clone(), fund: fund.clone(), shares, debt: amount, opened_at: env.ledger().timestamp() };
        env.storage().persistent().set(&Key::Loan(id), &loan);
        env.storage().persistent().extend_ttl(&Key::Loan(id), TTL / 2, TTL);
        Borrowed { owner, loan: id, fund, shares, usdc: amount }.publish(&env);
        Ok(id)
    }

    pub fn loan(env: Env, loan_id: u64) -> Result<Loan, Error> {
        loan(&env, loan_id)
    }

    /// What was lent, plus the DEMO interest until now.
    pub fn owed(env: Env, loan_id: u64) -> Result<i128, Error> {
        Ok(owed(&env, &loan(&env, loan_id)?))
    }

    /// Pays the loan back and returns the shares. The debt grows every second, so the owner signs for the most
    /// they will pay and gets the rest back at once. Returns what it cost.
    pub fn repay(env: Env, owner: Address, loan_id: u64, max_usdc: i128) -> Result<i128, Error> {
        owner.require_auth();
        let loan = loan(&env, loan_id)?;
        if loan.owner != owner {
            return Err(Error::NotOwner);
        }
        let owed = owed(&env, &loan);
        if max_usdc < owed {
            return Err(Error::TooLittle);
        }
        let (me, usdc) = (env.current_contract_address(), usdc(&env));
        usdc.transfer(&owner, &me, &max_usdc);
        usdc.transfer(&me, &owner, &(max_usdc - owed));
        TokenClient::new(&env, &loan.fund).transfer(&me, &owner, &loan.shares);
        env.storage().persistent().remove(&Key::Loan(loan_id));
        Repaid { owner, loan: loan_id, usdc: owed }.publish(&env);
        Ok(owed)
    }

    pub fn healthy(env: Env, loan_id: u64) -> Result<bool, Error> {
        let loan = loan(&env, loan_id)?;
        Ok(owed(&env, &loan) <= limit(&env, &depth(&env, &loan.fund, loan.shares)))
    }

    /// Sells the shares of a bad loan through Ebb, repays the debt and gives the owner the rest. Anyone may call it.
    /// All the shares are sold within the largest discount, or nothing changes and the loan stays open.
    pub fn liquidate(env: Env, loan_id: u64, min_out: i128) -> Result<Liquidated, Error> {
        let loan = loan(&env, loan_id)?;
        let owed = owed(&env, &loan);
        let now = depth(&env, &loan.fund, loan.shares);
        if owed <= limit(&env, &now) {
            return Err(Error::StillHealthy);
        }
        // A thin line lowers the limit, but it never makes the owner's shares go for less.
        if now.sellable < loan.shares {
            panic_with_error!(&env, EbbError::NoLiquidity);
        }
        let sale = sell(&env, &loan, min_out.max(now.out));
        let (sale_id, out, at_nav) = (u64::try_from_val(&env, &field(&sale, "id")), number(&env, &sale, "out"), number(&env, &sale, "crossed"));

        let repaid = owed.min(out);
        let mut to_owner = out - repaid;
        let usdc = usdc(&env);
        // An owner whose wallet takes no USDC cannot block this. The market then keeps the rest.
        if to_owner > 0 && usdc.try_transfer(&env.current_contract_address(), &loan.owner, &to_owner).is_err() {
            to_owner = 0;
        }
        env.storage().persistent().remove(&Key::Loan(loan_id));
        let done = Liquidated {
            loan: loan_id,
            shares: loan.shares,
            owed,
            out,
            at_nav,
            repaid,
            to_owner,
            bad_debt: owed - repaid,
            sale: sale_id.unwrap(),
        };
        LiquidatedEvent {
            owner: loan.owner,
            loan: loan_id,
            fund: loan.fund,
            shares: done.shares,
            owed,
            out,
            at_nav,
            repaid,
            to_owner,
            bad_debt: done.bad_debt,
            sale: done.sale,
        }
        .publish(&env);
        Ok(done)
    }
}

fn config(env: &Env) -> Config {
    env.storage().instance().get(&Key::Config).unwrap()
}

fn usdc(env: &Env) -> TokenClient<'_> {
    TokenClient::new(env, &config(env).usdc)
}

fn loan(env: &Env, id: u64) -> Result<Loan, Error> {
    env.storage().persistent().get(&Key::Loan(id)).ok_or(Error::LoanNotFound)
}

/// Rounded up, in the market's favour.
fn owed(env: &Env, loan: &Loan) -> i128 {
    let seconds = (env.ledger().timestamp() - loan.opened_at) as i128;
    let rate = config(env).rate_bps_per_min as i128;
    loan.debt + (loan.debt * rate * seconds + 60 * BPS - 1) / (60 * BPS)
}

fn depth(env: &Env, fund: &Address, shares: i128) -> Depth {
    let c = config(env);
    match BookClient::new(env, &c.book).try_depth(fund, &shares, &c.max_discount_bps) {
        Ok(Ok(d)) => d,
        Err(Ok(e)) => panic_with_error!(env, e),
        _ => panic_with_error!(env, EbbError::NavStale),
    }
}

fn limit(env: &Env, now: &Depth) -> i128 {
    let part = now.shares * now.nav * config(env).ltv_bps as i128 / (UNIT * BPS);
    part.min(now.out)
}

fn sell(env: &Env, loan: &Loan, min_out: i128) -> Map<Symbol, Val> {
    let (me, book) = (env.current_contract_address(), config(env).book);
    // Ebb takes the shares from here, one call further down. This allows exactly that.
    env.authorize_as_current_contract(vec![
        env,
        InvokerContractAuthEntry::Contract(SubContractInvocation {
            context: ContractContext {
                contract: loan.fund.clone(),
                fn_name: symbol_short!("transfer"),
                args: (me.clone(), book.clone(), loan.shares).into_val(env),
            },
            sub_invocations: vec![env],
        }),
    ]);
    let until = env.ledger().timestamp() + QUOTE_SECONDS;
    match BookClient::new(env, &book).try_exit(&me, &loan.fund, &loan.shares, &min_out, &until, &MuxedAddress::from(&me)) {
        Ok(Ok(sale)) => sale,
        Err(Ok(e)) => panic_with_error!(env, e),
        _ => panic_with_error!(env, EbbError::NoLiquidity),
    }
}

fn field(sale: &Map<Symbol, Val>, name: &str) -> Val {
    sale.get_unchecked(Symbol::new(sale.env(), name))
}

fn number(env: &Env, sale: &Map<Symbol, Val>, name: &str) -> i128 {
    i128::try_from_val(env, &field(sale, name)).unwrap()
}
