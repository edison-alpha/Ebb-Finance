use ebb_types::{ONE, UNIT, YEAR};

/// Ebb keeps 1 basis point of what a sale is worth.
pub const FEE_DIVISOR: i128 = 10_000;
pub const BPS: i128 = ONE / 10_000;

/// The part a buyer always takes, plus a yearly rate over the wait. Rounded up, so a buyer
/// never pays more than the bid says.
pub fn discount(base_bps: u32, rate_bps: u32, wait: u64) -> i128 {
    let over_wait = rate_bps as i128 * wait as i128 * BPS;
    base_bps as i128 * BPS + (over_wait + YEAR - 1) / YEAR
}

/// USDC for `shares` at the fund's price less `discount`, rounded down.
pub fn cost(shares: i128, nav: i128, discount: i128) -> i128 {
    shares * nav * (ONE - discount) / (UNIT * ONE)
}

/// The most shares `usdc` pays for.
pub fn affordable(usdc: i128, nav: i128, discount: i128) -> i128 {
    usdc * UNIT * ONE / (nav * (ONE - discount))
}
