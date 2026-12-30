#![no_std]
//! More made-up funds, next to BENJI. It approves accounts, hands out test shares and pays out.
//! Nothing here is part of Ebb, and nothing here has value.
use ebb_types::{Error, GuardClient, UNIT};
use soroban_sdk::{
    contract, contractclient, contractevent, contractimpl, contracttype,
    token::{StellarAssetClient, TokenClient},
    Address, Env, Vec,
};

pub const START_SHARES: i128 = 250_000 * UNIT;
const TTL: u32 = 17_280 * 60;

/// The stand-in that runs our BENJI and the test dollar.
#[contractclient(name = "FirstIssuerClient")]
pub trait FirstIssuer {
    fn open_account(env: Env, user: Address);
}

#[contracttype]
#[derive(Clone)]
pub struct Config {
    pub admin: Address,
    pub guard: Address,
    pub usdc: Address,
    pub first: Address,
}

#[contracttype]
enum Key {
    Config,
    Funds,
}

#[contractevent]
pub struct Redeemed {
    #[topic]
    pub holder: Address,
    pub fund: Address,
    pub shares: i128,
    pub usdc: i128,
}

#[contract]
pub struct MockFunds;

#[contractimpl]
impl MockFunds {
    pub fn __constructor(env: Env, admin: Address, guard: Address, usdc: Address, first: Address) {
        env.storage().instance().set(&Key::Config, &Config { admin, guard, usdc, first });
        env.storage().instance().set(&Key::Funds, &Vec::<Address>::new(&env));
    }

    /// Takes on a fund whose token this contract is the admin of.
    pub fn add_fund(env: Env, fund: Address) {
        config(&env).admin.require_auth();
        let mut funds = funds(&env);
        if !funds.contains(&fund) {
            funds.push_back(fund);
            env.storage().instance().set(&Key::Funds, &funds);
        }
    }

    /// Everything a visitor needs in every fund, for one signature.
    /// Calling it again fills the balances back up to where they started.
    pub fn open_account(env: Env, user: Address) {
        user.require_auth();
        FirstIssuerClient::new(&env, &config(&env).first).open_account(&user);
        for fund in funds(&env).iter() {
            let asset = StellarAssetClient::new(&env, &fund);
            asset.trust(&user);
            asset.set_authorized(&user, &true);
            let missing = START_SHARES - TokenClient::new(&env, &fund).balance(&user);
            if missing > 0 {
                asset.mint(&user, &missing);
            }
        }
        env.storage().instance().extend_ttl(TTL / 2, TTL);
    }

    /// Hands shares back at the full price, paid at once from the test dollars held here.
    pub fn redeem(env: Env, holder: Address, fund: Address, shares: i128) -> Result<i128, Error> {
        holder.require_auth();
        if shares <= 0 {
            return Err(Error::BadInput);
        }
        known(&env, &fund)?;
        let c = config(&env);
        let nav = match GuardClient::new(&env, &c.guard).try_nav(&fund) {
            Ok(Ok(n)) => n,
            Err(Ok(e)) => return Err(e),
            _ => return Err(Error::NavStale),
        };
        let usdc = shares * nav.price / UNIT;
        TokenClient::new(&env, &fund).burn(&holder, &shares);
        TokenClient::new(&env, &c.usdc).transfer(&env.current_contract_address(), &holder, &usdc);
        Redeemed { holder, fund, shares, usdc }.publish(&env);
        Ok(usdc)
    }

    pub fn set_holder(env: Env, fund: Address, who: Address, allowed: bool) -> Result<(), Error> {
        config(&env).admin.require_auth();
        known(&env, &fund)?;
        StellarAssetClient::new(&env, &fund).set_authorized(&who, &allowed);
        Ok(())
    }

    pub fn grant(env: Env, fund: Address, to: Address, shares: i128) -> Result<(), Error> {
        config(&env).admin.require_auth();
        known(&env, &fund)?;
        StellarAssetClient::new(&env, &fund).mint(&to, &shares);
        Ok(())
    }

    pub fn funds(env: Env) -> Vec<Address> {
        funds(&env)
    }

    pub fn config(env: Env) -> Config {
        config(&env)
    }
}

fn config(env: &Env) -> Config {
    env.storage().instance().get(&Key::Config).unwrap()
}

fn funds(env: &Env) -> Vec<Address> {
    env.storage().instance().get(&Key::Funds).unwrap()
}

fn known(env: &Env, fund: &Address) -> Result<(), Error> {
    if funds(env).contains(fund) {
        Ok(())
    } else {
        Err(Error::NotRegistered)
    }
}
