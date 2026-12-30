#![no_std]
//! A broken fund token, for one test: whatever `short` sends arrives one unit light, so part
//! of a sale would stay with Ebb. Ebb has to refuse such a sale with `BalanceChanged`.
use soroban_sdk::{contract, contractimpl, contracttype, Address, Env, MuxedAddress};

#[contracttype]
enum Key {
    Balance(Address),
    Short,
}

#[contract]
pub struct LeakyFund;

#[contractimpl]
impl LeakyFund {
    pub fn give(env: Env, to: Address, amount: i128) {
        env.storage().persistent().set(&Key::Balance(to), &amount);
    }

    pub fn short(env: Env, who: Address) {
        env.storage().instance().set(&Key::Short, &who);
    }

    pub fn authorized(_env: Env, _id: Address) -> bool {
        true
    }

    pub fn balance(env: Env, id: Address) -> i128 {
        env.storage().persistent().get(&Key::Balance(id)).unwrap_or(0)
    }

    pub fn transfer(env: Env, from: Address, to: MuxedAddress, amount: i128) {
        from.require_auth();
        let to = to.address();
        let short: Option<Address> = env.storage().instance().get(&Key::Short);
        let moved = if short.as_ref() == Some(&from) { amount - 1 } else { amount };
        let (a, b) = (Self::balance(env.clone(), from.clone()), Self::balance(env.clone(), to.clone()));
        Self::give(env.clone(), from, a - moved);
        Self::give(env, to, b + moved);
    }
}
