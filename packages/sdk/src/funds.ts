/** A fund people can trade on Ebb. All of ours are made up, and a share of each is worth 1 USDC. */
export type Fund = { code: string; name: string; /** Its token contract. */ token: string };

export type DemoBid = { usdc: number; /** Basis points taken whatever the wait. */ base: number; /** Basis points per year of waiting. */ rate: number };

/** What our own test buyers keep in line: someone at full price, then two trading firms.
 *  The harder a fund is to cash in, the more a firm asks for. */
export const demoLines: Record<string, { name: string; investor: DemoBid; firm_a: DemoBid; firm_b: DemoBid }> = {
  LXF: { name: "Demo money fund", investor: { usdc: 6_000, base: 0, rate: 0 }, firm_a: { usdc: 40_000, base: 1, rate: 300 }, firm_b: { usdc: 120_000, base: 3, rate: 500 } },
  TRF: { name: "Demo treasury fund", investor: { usdc: 4_000, base: 0, rate: 0 }, firm_a: { usdc: 60_000, base: 1, rate: 350 }, firm_b: { usdc: 80_000, base: 3, rate: 550 } },
  BDF: { name: "Demo bond fund", investor: { usdc: 3_000, base: 0, rate: 0 }, firm_a: { usdc: 30_000, base: 8, rate: 500 }, firm_b: { usdc: 60_000, base: 12, rate: 700 } },
  CRF: { name: "Demo loan fund", investor: { usdc: 2_000, base: 0, rate: 0 }, firm_a: { usdc: 20_000, base: 20, rate: 900 }, firm_b: { usdc: 40_000, base: 28, rate: 1_100 } },
  PRF: { name: "Demo property fund", investor: { usdc: 1_000, base: 0, rate: 0 }, firm_a: { usdc: 15_000, base: 30, rate: 900 }, firm_b: { usdc: 25_000, base: 40, rate: 1_200 } },
};
