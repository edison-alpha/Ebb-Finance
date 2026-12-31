//! The same promises, checked against many different inputs. Every case is a test of its own, so a
//! failure names the input that broke it.
use crate::funds::more;
use crate::setup::*;
use ebb_book::{discount, Book, FEE_DIVISOR, MAX_FILLS, MAX_ORDERS, MAX_PER_OWNER};
use ebb_types::{Error, ONE, UNIT, YEAR};
use soroban_sdk::Address;

/// One test per name; the number in the name is the input.
macro_rules! each {
    ($run:ident: $($name:ident)*) => {
        mod $run {
            $(#[test]
            fn $name() {
                super::$run(stringify!($name)[1..].parse().unwrap());
            })*
        }
    };
}

/// Small and repeatable, so a failing market can be played again.
struct Dice(u64);

impl Dice {
    fn below(&mut self, n: u64) -> u64 {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        (z ^ (z >> 31)) % n
    }
    fn amount(&mut self, most: i128) -> i128 {
        1 + self.below(most.max(1) as u64) as i128
    }
}

/// Eight people trade, change their minds, spend their money elsewhere and lose their approval.
fn random_market(seed: u64) {
    let w = world();
    let fund = &w.lxf.address;
    let mut dice = Dice(seed);
    let people: [Address; 8] = core::array::from_fn(|_| w.person(20_000, 20_000));
    let wallets = || people.each_ref().map(|p| w.holds(p));
    let mut now = SATURDAY;
    let mut seq = 1;
    let mut nav = UNIT;

    for step in 0..30 {
        let (before, book): (_, Book) = (wallets(), w.book.book(fund));
        let fees = w.usdc.balance(&w.treasury);
        let i = dice.below(8) as usize;
        let who = &people[i];
        let other = &people[dice.below(8) as usize];
        let some_bid = (!book.bids.is_empty()).then(|| book.bids.get_unchecked(dice.below(book.bids.len() as u64) as u32));
        let some_ask = (!book.asks.is_empty()).then(|| book.asks.get_unchecked(dice.below(book.asks.len() as u64) as u32));

        let done = match dice.below(20) {
            0..=4 => {
                let (base, rate) = if dice.below(3) == 0 { (0, 0) } else { (dice.below(50) as u32, dice.below(900) as u32) };
                let usdc = dice.amount(units(6_000));
                w.try_bid(who, usdc, base, rate).map(|p| {
                    assert_eq!(before[i].1 - w.usdc.balance(who), p.usdc, "a buyer pays what the receipt says");
                    assert_eq!(w.lxf.balance(who) - before[i].0, p.shares);
                    assert!(p.usdc + p.resting <= usdc);
                })
            }
            5..=7 => {
                let shares = dice.amount(units(6_000));
                w.try_ask(who, shares).map(|p| {
                    assert_eq!(before[i].0 - w.lxf.balance(who), p.shares, "a seller gives what the receipt says");
                    assert_eq!(w.usdc.balance(who) - before[i].1, p.usdc);
                    assert!(p.shares + p.resting <= shares);
                })
            }
            8..=12 => {
                let shares = dice.amount(before[i].0.min(units(8_000)).max(1));
                if before[i].0 < shares {
                    continue;
                }
                let quote = said(w.book.try_quote(fund, &shares, &Some(who.clone())));
                w.try_exit(who, shares, 0).map(|sale| {
                    let quote = quote.unwrap();
                    assert_eq!((sale.out, sale.fee, &sale.fills), (quote.out, quote.fee, &quote.fills), "a sale pays its quote");
                    assert_eq!(w.holds(who), (before[i].0 - shares, before[i].1 + sale.out));
                    assert!(!sale.fills.is_empty() && sale.fills.len() <= MAX_FILLS);
                    assert_eq!(sale.fills.iter().map(|f| f.shares).sum::<i128>(), shares);
                    assert_eq!(sale.fills.iter().map(|f| f.usdc).sum::<i128>(), sale.out + sale.fee);
                    assert_eq!(sale.fee, sale.gross / FEE_DIVISOR);
                    let mut last = 0;
                    for fill in sale.fills.iter() {
                        let bid = book.bids.iter().find(|b| b.bid.id == fill.bid).unwrap();
                        assert!(fill.discount >= last, "cheapest buyers first");
                        last = fill.discount;
                        assert_eq!(fill.discount, discount(bid.bid.base_bps, bid.bid.rate_bps, sale.wait));
                        assert!(fill.usdc <= bid.usable && fill.usdc <= bid.bid.left, "never more than the bid");
                        assert!(fill.usdc * UNIT * ONE <= fill.shares * nav * (ONE - fill.discount), "never above the bid's price");
                        assert_ne!(&fill.buyer, who, "nobody buys from themselves");
                    }
                })
            }
            13 => match some_bid {
                Some(b) => {
                    let r = said(w.book.try_cancel_bid(who, fund, &b.bid.id));
                    assert_eq!(r, if b.bid.owner == *who { Ok(()) } else { Err(Error::NotFound) });
                    r
                }
                None => continue,
            },
            14 => match some_ask {
                Some(a) => {
                    let r = said(w.book.try_cancel_ask(who, fund, &a.ask.id));
                    assert_eq!(r, if a.ask.owner == *who { Ok(()) } else { Err(Error::NotFound) });
                    r
                }
                None => continue,
            },
            15 => match (some_ask, some_bid) {
                (Some(a), Some(b)) => said(w.book.try_cross(fund, &a.ask.id, &b.bid.id)).map(|_| {
                    assert!(b.bid.at_nav());
                }),
                _ => continue,
            },
            16 => match some_bid {
                Some(b) => said(w.book.try_prune_bid(fund, &b.bid.id)).map(|_| {
                    assert!(b.usable < UNIT / 100, "a good order cannot be cleared by others");
                }),
                None => continue,
            },
            17 => {
                // Money leaves a wallet that still has orders standing.
                w.usdc.transfer(who, other, &(before[i].1 / 2));
                Ok(())
            }
            18 => {
                w.issuer.set_holder(who, &(dice.below(3) > 0));
                Ok(())
            }
            _ => {
                now += dice.below(30) * HOUR;
                w.at(now);
                if dice.below(3) > 0 {
                    let next = nav + nav * (dice.below(201) as i128 - 100) / 10_000;
                    seq += 1;
                    w.publish(seq, now, next);
                    nav = next;
                }
                Ok(())
            }
        };

        let after = wallets();
        let sum = |all: &[(i128, i128); 8]| all.iter().fold((0, 0), |s, h| (s.0 + h.0, s.1 + h.1));
        let paid = w.usdc.balance(&w.treasury) - fees;
        assert!(paid >= 0);
        assert_eq!(sum(&before), (sum(&after).0, sum(&after).1 + paid), "step {step}: money appeared or vanished");
        assert_eq!(w.ebb_holds(), (0, 0), "step {step}: Ebb kept something");
        let book_now = w.book.book(fund);
        if done.is_err() {
            assert_eq!((before, book), (after, book_now), "step {step}: a refused call changed something");
            continue;
        }
        assert!(book_now.bids.len() <= MAX_ORDERS && book_now.asks.len() <= MAX_ORDERS);
        for p in &people {
            assert!(book_now.bids.iter().filter(|b| b.bid.owner == *p).count() as u32 <= MAX_PER_OWNER);
            assert!(book_now.asks.iter().filter(|a| a.ask.owner == *p).count() as u32 <= MAX_PER_OWNER);
        }
    }
}
each! { random_market:
    m0 m1 m2 m3 m4 m5 m6 m7 m8 m9 m10 m11 m12 m13 m14 m15 m16 m17 m18 m19
    m20 m21 m22 m23 m24 m25 m26 m27 m28 m29 m30 m31 m32 m33 m34 m35 m36 m37 m38 m39
    m40 m41 m42 m43 m44 m45 m46 m47 m48 m49 m50 m51 m52 m53 m54 m55 m56 m57 m58 m59
    m60 m61 m62 m63 m64 m65 m66 m67 m68 m69 m70 m71 m72 m73 m74 m75 m76 m77 m78 m79
    m80 m81 m82 m83 m84 m85 m86 m87 m88 m89 m90 m91 m92 m93 m94 m95 m96 m97 m98 m99
    m100 m101 m102 m103 m104 m105 m106 m107 m108 m109 m110 m111 m112 m113 m114 m115 m116 m117 m118 m119
    m120 m121 m122 m123 m124 m125 m126 m127 m128 m129 m130 m131 m132 m133 m134 m135 m136 m137 m138 m139
    m140 m141 m142 m143 m144 m145 m146 m147 m148 m149 m150 m151 m152 m153 m154 m155 m156 m157 m158 m159
    m160 m161 m162 m163 m164 m165 m166 m167 m168 m169 m170 m171 m172 m173 m174 m175 m176 m177 m178 m179
    m180 m181 m182 m183 m184 m185 m186 m187 m188 m189 m190 m191 m192 m193 m194 m195 m196 m197 m198 m199
}

/// The same with a fund that takes shares back. No money or share may appear or vanish, whoever
/// ends up paying, and no seller may get less than they agreed to.
fn market_with_a_fund(seed: u64) {
    let mut m = more();
    m.w.lxf = soroban_sdk::token::TokenClient::new(&m.w.env, &m.a.address);
    let (w, door) = (&m.w, &m.funds.address);
    let fund = &w.lxf.address;
    let mut dice = Dice(seed ^ 0xca54);
    let people: [Address; 6] = core::array::from_fn(|_| m.visitor());
    let wallets = || people.each_ref().map(|p| w.holds(p));
    // Every dollar there is, and every share that was not handed back.
    let all = || {
        let (shares, usdc) = wallets().iter().fold(w.ebb_holds(), |s, h| (s.0 + h.0, s.1 + h.1));
        (shares, usdc + w.usdc.balance(&w.treasury) + w.usdc.balance(door))
    };
    let start = all();
    let (mut now, mut seq, mut nav, mut handed_back) = (SATURDAY, 1, UNIT, 0);

    for step in 0..30 {
        let (before, book, fees) = (wallets(), w.book.book(fund), w.usdc.balance(&w.treasury));
        let i = dice.below(6) as usize;
        let who = &people[i];
        let some_bid = (!book.bids.is_empty()).then(|| book.bids.get_unchecked(dice.below(book.bids.len() as u64) as u32).bid);
        let some_ask = (!book.asks.is_empty()).then(|| book.asks.get_unchecked(dice.below(book.asks.len() as u64) as u32).ask);
        let done = match dice.below(12) {
            0..=1 => {
                let (base, rate) = if dice.below(2) == 0 { (0, 0) } else { (dice.below(50) as u32, dice.below(900) as u32) };
                w.try_bid(who, dice.amount(units(4_000)), base, rate).map(|_| ())
            }
            2..=4 => {
                let shares = dice.amount(units(6_000));
                let until = now + 1 + dice.below(24) * HOUR;
                let sum = w.lxf.allowance(who, &w.book.address) + shares;
                said(w.book.try_place_ask(who, fund, &shares, &until, &(dice.below(4) > 0), &w.allow(sum))).map(|_| ())
            }
            5..=6 => {
                let shares = dice.amount(units(5_000));
                // Around what the sale is worth, so the limit decides about half of them.
                let least = shares * nav / UNIT * (9_900 + dice.below(120) as i128) / 10_000;
                let quote = said(w.book.try_quote(fund, &shares, &Some(who.clone())));
                let sold = w.try_exit(who, shares, least);
                match (&sold, &quote) {
                    (Ok(_), _) => assert!(w.usdc.balance(who) - before[i].1 >= least, "step {step}: less than the seller agreed to"),
                    (Err(Error::Slippage), Ok(q)) => assert!(q.out < least, "step {step}: refused a good price"),
                    _ => {}
                }
                sold.map(|_| ())
            }
            7 => match (some_ask, some_bid) {
                (Some(a), Some(b)) => said(w.book.try_cross(fund, &a.id, &b.id)).map(|_| ()),
                _ => continue,
            },
            8..=10 => match some_ask {
                Some(a) => {
                    let paid = said(w.book.try_cash_in(fund, &a.id));
                    match paid {
                        Ok(usdc) => {
                            assert!(a.to_fund && a.expires_at <= now, "step {step}: the fund was asked too early");
                            let s = people.iter().position(|p| *p == a.owner).unwrap();
                            let shares = before[s].0 - w.lxf.balance(&a.owner);
                            assert!(shares > 0 && shares <= a.left);
                            assert_eq!((usdc, w.usdc.balance(&a.owner) - before[s].1), (shares * nav / UNIT, shares * nav / UNIT), "step {step}: not the full price");
                            assert_eq!(w.usdc.balance(&w.treasury), fees, "step {step}: Ebb took a fee for what the fund paid");
                            handed_back += shares;
                        }
                        Err(Error::StillGood) => assert!(a.expires_at > now),
                        Err(_) => {}
                    }
                    paid.map(|_| ())
                }
                None => continue,
            },
            _ => {
                now += 1 + dice.below(12) * HOUR;
                w.at(now);
                nav += nav * (dice.below(201) as i128 - 100) / 10_000;
                seq += 1;
                w.publish(seq, now, nav);
                Ok(())
            }
        };
        assert_eq!(all(), (start.0 - handed_back, start.1), "step {step}: money or shares appeared or vanished");
        assert_eq!(w.ebb_holds(), (0, 0), "step {step}: Ebb kept something");
        if done.is_err() {
            assert_eq!((before, book), (wallets(), w.book.book(fund)), "step {step}: a refused call changed something");
        }
    }
}
each! { market_with_a_fund:
    f0 f1 f2 f3 f4 f5 f6 f7 f8 f9 f10 f11 f12 f13 f14 f15 f16 f17 f18 f19
    f20 f21 f22 f23 f24 f25 f26 f27 f28 f29 f30 f31 f32 f33 f34 f35 f36 f37 f38 f39
    f40 f41 f42 f43 f44 f45 f46 f47 f48 f49 f50 f51 f52 f53 f54 f55 f56 f57 f58 f59
}

/// The discount is the exact one, rounded up by less than the smallest step there is.
fn exact_discount(n: u64) {
    let mut dice = Dice(n);
    let (base, rate) = (dice.below(1_001) as u32, dice.below(5_001) as u32);
    let wait = dice.below(12 * 86_400);
    // Both sides multiplied by 10,000 years in seconds, so nothing has to be divided.
    let exact = base as i128 * ONE * YEAR + rate as i128 * wait as i128 * ONE;
    let ours = discount(base, rate, wait) * 10_000 * YEAR;
    assert!(ours >= exact && ours - exact < 10_000 * YEAR, "{base} bps + {rate} bps a year over {wait} s");
    assert!(discount(base, rate, wait + 3_600) >= discount(base, rate, wait), "waiting longer never costs less");
}
each! { exact_discount:
    d0 d1 d2 d3 d4 d5 d6 d7 d8 d9 d10 d11 d12 d13 d14 d15 d16 d17 d18 d19
    d20 d21 d22 d23 d24 d25 d26 d27 d28 d29 d30 d31 d32 d33 d34 d35 d36 d37 d38 d39
}

/// Is the issuer in the office? Written from the office hours alone, apart from the contract's own way.
fn office_is_open(time: u64) -> bool {
    let local = time + 7 * HOUR;
    let monday_based = (local / 86_400 + 3) % 7;
    let hour = local % 86_400 / HOUR;
    monday_based < 5 && (9..17).contains(&hour)
}

/// The wait for the issuer, compared with walking through the week minute by minute.
fn wait_through_the_week(n: u64) {
    let w = world();
    let now = FRIDAY_CLOSE + n * 3 * HOUR + n * 60;
    w.at(now);
    let mut opens = now;
    while !office_is_open(opens) {
        opens += 60;
    }
    assert_eq!(w.guard.payout_wait(&w.lxf.address), opens - now + 86_400);
}
each! { wait_through_the_week:
    t0 t1 t2 t3 t4 t5 t6 t7 t8 t9 t10 t11 t12 t13 t14 t15 t16 t17 t18 t19
    t20 t21 t22 t23 t24 t25 t26 t27 t28 t29 t30 t31 t32 t33 t34 t35 t36 t37 t38 t39
    t40 t41 t42 t43 t44 t45 t46 t47 t48 t49 t50 t51 t52 t53 t54 t55
}

/// A price is good until two hours after the next closing time, and never for more than four days.
fn price_goes_stale(n: u64) {
    let w = world();
    let now = FRIDAY_CLOSE + n * 6 * HOUR + n * 60;
    w.at(now);
    w.publish(2, now, UNIT);
    let mut closes = now + 60;
    while !(office_is_open(closes - 60) && !office_is_open(closes)) {
        closes += 60;
    }
    let last = (closes + 2 * HOUR).min(now + 96 * HOUR);
    w.at(last);
    assert!(w.guard.try_nav(&w.lxf.address).is_ok());
    w.at(last + 1);
    assert_eq!(said(w.guard.try_nav(&w.lxf.address)), Err(Error::NavStale));
    let seller = w.person(100, 0);
    assert_eq!(w.try_exit(&seller, units(100), 0), Err(Error::NavStale));
}
each! { price_goes_stale:
    p0 p1 p2 p3 p4 p5 p6 p7 p8 p9 p10 p11 p12 p13 p14 p15 p16 p17 p18 p19
    p20 p21 p22 p23 p24 p25 p26 p27
}
