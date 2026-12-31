use ebb_book::{Allow, EbbBook, EbbBookClient, Placed, Quote};
use ebb_types::{Error, Hours, NavReport, NavSig, NavSigner, UNIT};
use ed25519_dalek::{Signer, SigningKey};
use ml_dsa::{ExpandedSigningKey, MlDsa65};
use mock_issuer::{MockIssuer, MockIssuerClient};
use nav_guard::{NavGuard, NavGuardClient};
use soroban_sdk::{
    testutils::{Address as _, IssuerFlags, Ledger},
    token::{StellarAssetClient, TokenClient},
    vec,
    xdr::ToXdr,
    Address, Bytes, BytesN, Env, Vec,
};

pub const HOUR: u64 = 3_600;
/// Friday 1 January 2027, 17:00 WIB: the issuer closes and publishes a price.
pub const FRIDAY_CLOSE: u64 = 1_798_797_600;
/// Saturday 02:00 WIB, in the middle of the longest wait.
pub const SATURDAY: u64 = FRIDAY_CLOSE + 9 * HOUR;
/// Monday 08:00 WIB, an hour before the issuer opens.
pub const MONDAY: u64 = FRIDAY_CLOSE + 63 * HOUR;

pub const WIB_OFFICE: Hours = Hours { open: 9 * 3_600, close: 17 * 3_600, offset: 7 * 3_600, days: 0b11111, settle: 86_400 };

pub const fn units(n: i128) -> i128 {
    n * UNIT
}

pub struct World<'a> {
    pub env: Env,
    pub book: EbbBookClient<'a>,
    pub guard: NavGuardClient<'a>,
    pub issuer: MockIssuerClient<'a>,
    pub lxf: TokenClient<'a>,
    pub usdc: TokenClient<'a>,
    pub treasury: Address,
    pub keys: [SigningKey; 3],
}

pub fn world<'a>() -> World<'a> {
    world_with(false)
}

/// With `clawback`, the fund can also take shares back out of a wallet. Our funds on testnet cannot.
pub fn world_with<'a>(clawback: bool) -> World<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|l| l.sequence_number = 1_000);
    env.cost_estimate().budget().reset_unlimited();
    let asset = |required: bool| {
        let sac = env.register_stellar_asset_contract_v2(Address::generate(&env));
        sac.issuer().set_flag(IssuerFlags::RevocableFlag);
        if required {
            sac.issuer().set_flag(IssuerFlags::RequiredFlag);
            if clawback {
                sac.issuer().set_flag(IssuerFlags::ClawbackEnabledFlag);
            }
        }
        sac.address()
    };
    let (lxf, usdc) = (asset(true), asset(false));
    let w = World::on(env.clone(), &lxf, &usdc, None);
    for token in [&lxf, &usdc] {
        StellarAssetClient::new(&env, token).set_admin(&w.issuer.address);
    }
    w.issuer.set_holder(&w.book.address, &true);
    w
}

impl World<'_> {
    /// Ebb on a Saturday, with one fund that has a price. The stand-in issuer does not run its token yet.
    pub fn on<'a>(env: Env, fund: &Address, usdc: &Address, door: Option<Address>) -> World<'a> {
        env.ledger().with_mut(|l| l.timestamp = SATURDAY);
        let (admin, treasury) = (Address::generate(&env), Address::generate(&env));
        let guard = env.register(NavGuard, (&admin,));
        let book = env.register(EbbBook, (&admin, &guard, usdc, &treasury, units(10)));
        let issuer = env.register(MockIssuer, (&admin, &guard, fund, usdc));
        let w = World {
            book: EbbBookClient::new(&env, &book),
            guard: NavGuardClient::new(&env, &guard),
            issuer: MockIssuerClient::new(&env, &issuer),
            lxf: TokenClient::new(&env, fund),
            usdc: TokenClient::new(&env, usdc),
            treasury,
            keys: [1u8, 2, 3].map(|n| SigningKey::from_bytes(&[n; 32])),
            env,
        };
        w.guard.add_fund(fund, &w.signers(), &WIB_OFFICE);
        w.book.add_fund(fund, &door);
        w.publish(1, FRIDAY_CLOSE, UNIT);
        w
    }

    pub fn signers(&self) -> Vec<NavSigner> {
        Vec::from_iter(&self.env, self.keys.iter().map(|k| self.signer(k)))
    }

    pub fn signer(&self, key: &SigningKey) -> NavSigner {
        let pq = Bytes::from_slice(&self.env, &pq_key(key).verifying_key().encode());
        NavSigner {
            key: BytesN::from_array(&self.env, &key.verifying_key().to_bytes()),
            pq_hash: self.env.crypto().sha256(&pq).to_bytes(),
        }
    }

    pub fn sign(&self, key: &SigningKey, seq: u64, as_of: u64, price: i128) -> NavSig {
        self.sign_for(&self.lxf.address, key, seq, as_of, price)
    }

    pub fn sign_for(&self, fund: &Address, key: &SigningKey, seq: u64, as_of: u64, price: i128) -> NavSig {
        let message = (
            self.env.ledger().network_id(),
            self.guard.address.clone(),
            fund.clone(),
            seq,
            as_of,
            price,
        )
            .to_xdr(&self.env);
        let bytes: std::vec::Vec<u8> = message.iter().collect();
        NavSig {
            signer: BytesN::from_array(&self.env, &key.verifying_key().to_bytes()),
            price,
            sig: BytesN::from_array(&self.env, &key.sign(&bytes).to_bytes()),
            pq_key: exact(&self.env, &pq_key(key).verifying_key().encode()),
            pq_sig: self.pq_sign(key, &bytes, b"ebb-nav-v1"),
        }
    }

    pub fn pq_sign(&self, key: &SigningKey, message: &[u8], context: &[u8]) -> BytesN<3309> {
        exact(&self.env, &pq_key(key).sign_deterministic(message, context).unwrap().encode())
    }

    pub fn publish(&self, seq: u64, as_of: u64, price: i128) {
        self.report(seq, as_of, [price; 3]).unwrap();
    }

    pub fn report(&self, seq: u64, as_of: u64, prices: [i128; 3]) -> Result<(), Error> {
        let mut sigs = vec![&self.env];
        for (key, price) in self.keys.iter().zip(prices) {
            sigs.push_back(self.sign(key, seq, as_of, price));
        }
        said(self.guard.try_submit_nav(&self.lxf.address, &NavReport { seq, as_of }, &sigs))
    }

    pub fn at(&self, time: u64) {
        self.env.ledger().with_mut(|l| {
            l.sequence_number += 1;
            l.timestamp = time;
        });
    }

    /// Someone the fund approved, holding this much of each.
    pub fn person(&self, lxf: i128, usdc: i128) -> Address {
        let who = Address::generate(&self.env);
        self.issuer.set_holder(&who, &true);
        self.issuer.grant(&who, &units(lxf), &units(usdc));
        who
    }

    pub fn allow(&self, amount: i128) -> Allow {
        Allow { amount, until: self.env.ledger().sequence() + 200_000 }
    }

    pub fn try_bid(&self, who: &Address, usdc: i128, base: u32, rate: u32) -> Result<Placed, Error> {
        let expires = self.env.ledger().timestamp() + 7 * 24 * HOUR;
        let sum = self.usdc.allowance(who, &self.book.address) + usdc;
        said(self.book.try_place_bid(who, &self.lxf.address, &usdc, &base, &rate, &expires, &self.allow(sum)))
    }

    pub fn bid(&self, who: &Address, usdc: i128, base: u32, rate: u32) -> Placed {
        self.try_bid(who, usdc, base, rate).unwrap()
    }

    pub fn try_ask(&self, who: &Address, shares: i128) -> Result<Placed, Error> {
        let expires = self.env.ledger().timestamp() + 7 * 24 * HOUR;
        let sum = self.lxf.allowance(who, &self.book.address) + shares;
        said(self.book.try_place_ask(who, &self.lxf.address, &shares, &expires, &false, &self.allow(sum)))
    }

    pub fn ask(&self, who: &Address, shares: i128) -> Placed {
        self.try_ask(who, shares).unwrap()
    }

    pub fn try_exit(&self, who: &Address, shares: i128, min: i128) -> Result<Quote, Error> {
        let expires = self.env.ledger().timestamp() + 60;
        said(self.book.try_exit(who, &self.lxf.address, &shares, &min, &expires, &plain(who)))
    }

    pub fn quote(&self, shares: i128) -> Quote {
        self.book.quote(&self.lxf.address, &shares, &None)
    }

    pub fn holds(&self, who: &Address) -> (i128, i128) {
        (self.lxf.balance(who), self.usdc.balance(who))
    }

    pub fn ebb_holds(&self) -> (i128, i128) {
        self.holds(&self.book.address)
    }
}

/// The ML-DSA-65 key that belongs to a test source. Real sources make theirs separately.
pub fn pq_key(key: &SigningKey) -> ExpandedSigningKey<MlDsa65> {
    ExpandedSigningKey::from_seed(&key.to_bytes().into())
}

pub fn exact<const N: usize>(env: &Env, bytes: &[u8]) -> BytesN<N> {
    Bytes::from_slice(env, bytes).try_into().unwrap()
}

/// What a contract said, with anything but its own errors treated as a broken test.
pub fn said<T, C: std::fmt::Debug, E: std::fmt::Debug>(r: Result<Result<T, C>, Result<Error, E>>) -> Result<T, Error> {
    match r {
        Ok(v) => Ok(v.unwrap()),
        Err(e) => Err(e.unwrap()),
    }
}

pub fn plain(who: &Address) -> soroban_sdk::MuxedAddress {
    who.into()
}
