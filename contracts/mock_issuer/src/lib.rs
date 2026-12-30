#![no_std]
//! A stand-in for a fund issuer. It runs LXF, a made-up fund, and a test dollar.
//! Nothing here is part of Ebb, and nothing here has value.
use ebb_types::{Error, GuardClient, UNIT};
use soroban_sdk::{
    contract, contractevent, contractimpl, contracttype,
    token::{StellarAssetClient, TokenClient},
    Address, Env,
};

pub const START_SHARES: i128 = 250_000 * UNIT;
pub const START_USDC: i128 = 50_000 * UNIT;
const TTL: u32 = 17_280 * 60;

#[contracttype]
#[derive(Clone)]
pub struct Config {
    pub admin: Address,
    pub guard: Address,
    pub fund: Address,
    pub usdc: Address,
}

#[contracttype]
enum Key {
    Config,
}

#[contractevent]
pub struct Redeemed {
    #[topic]
    pub holder: Address,
    pub shares: i128,
    pub usdc: i128,
}

#[contract]
pub struct MockIssuer;

#[contractimpl]
impl MockIssuer {
    pub fn __constructor(env: Env, admin: Address, guard: Address, fund: Address, usdc: Address) {
        env.storage().instance().set(&Key::Config, &Config { admin, guard, fund, usdc });
    }

    /// Everything a visitor needs, for one signature: trustlines, the fund's approval, test money.
    /// Calling it again fills the balances back up to where they started.
    pub fn open_account(env: Env, user: Address) {
        user.require_auth();
        let c = config(&env);
        for (token, start) in [(&c.fund, START_SHARES), (&c.usdc, START_USDC)] {
            let asset = StellarAssetClient::new(&env, token);
            asset.trust(&user);
            if *token == c.fund {
                asset.set_authorized(&user, &true);
            }
            let missing = start - TokenClient::new(&env, token).balance(&user);
            if missing > 0 {
                asset.mint(&user, &missing);
            }
        }
        env.storage().instance().extend_ttl(TTL / 2, TTL);
    }

    /// Hands shares back at the full price. A real fund pays a day later and only when open;
    /// this one pays at once so the demo can show the whole circle.
    pub fn redeem(env: Env, holder: Address, shares: i128) -> Result<i128, Error> {
        holder.require_auth();
        if shares <= 0 {
            return Err(Error::BadInput);
        }
        let c = config(&env);
        let nav = match GuardClient::new(&env, &c.guard).try_nav(&c.fund) {
            Ok(Ok(n)) => n,
            Err(Ok(e)) => return Err(e),
            _ => return Err(Error::NavStale),
        };
        let usdc = shares * nav.price / UNIT;
        TokenClient::new(&env, &c.fund).burn(&holder, &shares);
        StellarAssetClient::new(&env, &c.usdc).mint(&holder, &usdc);
        Redeemed { holder, shares, usdc }.publish(&env);
        Ok(usdc)
    }

    pub fn set_holder(env: Env, who: Address, allowed: bool) {
        let c = config(&env);
        c.admin.require_auth();
        StellarAssetClient::new(&env, &c.fund).set_authorized(&who, &allowed);
    }

    pub fn grant(env: Env, to: Address, shares: i128, usdc: i128) {
        let c = config(&env);
        c.admin.require_auth();
        for (token, amount) in [(&c.fund, shares), (&c.usdc, usdc)] {
            if amount > 0 {
                StellarAssetClient::new(&env, token).mint(&to, &amount);
            }
        }
    }

    pub fn config(env: Env) -> Config {
        config(&env)
    }
}

fn config(env: &Env) -> Config {
    env.storage().instance().get(&Key::Config).unwrap()
}
