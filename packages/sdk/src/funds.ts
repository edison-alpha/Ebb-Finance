/** A fund people can trade on Ebb. Each is our own testnet version of a real one, with its ticker and its price. */
export type Fund = { code: string; /** Who runs the real one. */ name: string; /** Its token contract. */ token: string };

/** The fund the app opens with. `mock_issuer` runs it, `mock_funds` runs the others. */
export const MAIN_FUND = "BENJI";

export type DemoBid = { usdc: number; /** Basis points taken whatever the wait. */ base: number; /** Basis points per year of waiting. */ rate: number };

/** Who says what a share of the real fund is worth. Our server signs that price, and the contract keeps it. */
export const priceSources: Record<string, { name: string; url: string; /** Has to agree with the first before a price is signed. */ check?: string }> = {
  BENJI: { name: "Fixed at $1 by the fund’s own rules", url: "https://www.franklintempleton.com/" },
  USTBL: { name: "Chainlink’s feed of the fund’s price", url: "https://etherscan.io/address/0x477e363c51Ab0C4D13B22CD6B57D56d4a3Cb7Abe", check: "DefiLlama" },
  USDY: { name: "Ondo’s price contract on Ethereum", url: "https://etherscan.io/address/0xA0219AA5B31e65Bc920B5b6DFb8EdF0988121De0", check: "DefiLlama" },
  USTRY: { name: "Etherfuse", url: "https://api.etherfuse.com/lookup/bonds/cost", check: "Reflector" },
  CETES: { name: "Etherfuse", url: "https://api.etherfuse.com/lookup/bonds/cost", check: "Reflector" },
  TESOURO: { name: "Etherfuse", url: "https://api.etherfuse.com/lookup/bonds/cost", check: "Reflector" },
};

/** In this fund no test buyer pays the full price, so a visitor can watch the fund itself pay for a whole order. */
export const QUIET_FUND = "USTRY";

/** What our own test buyers keep in line: someone at full price, then two trading firms.
 *  The harder a fund is to cash in, the more a firm asks for. */
export const demoLines: Record<string, { name: string; /** What such a fund owns. */ owns: string; investor: DemoBid | null; firm_a: DemoBid; firm_b: DemoBid }> = {
  BENJI: { name: "Franklin Templeton", owns: "US government debt and cash", investor: { usdc: 6_000, base: 0, rate: 0 }, firm_a: { usdc: 40_000, base: 1, rate: 300 }, firm_b: { usdc: 120_000, base: 3, rate: 500 } },
  USTBL: { name: "Spiko", owns: "US Treasury bills", investor: { usdc: 5_000, base: 0, rate: 0 }, firm_a: { usdc: 50_000, base: 1, rate: 320 }, firm_b: { usdc: 90_000, base: 3, rate: 520 } },
  USDY: { name: "Ondo Finance", owns: "US Treasuries and bank deposits", investor: { usdc: 4_000, base: 0, rate: 0 }, firm_a: { usdc: 60_000, base: 1, rate: 350 }, firm_b: { usdc: 80_000, base: 3, rate: 550 } },
  USTRY: { name: "Etherfuse", owns: "US Treasury notes", investor: null, firm_a: { usdc: 30_000, base: 2, rate: 400 }, firm_b: { usdc: 60_000, base: 4, rate: 600 } },
  CETES: { name: "Etherfuse", owns: "Mexican government debt", investor: { usdc: 2_000, base: 0, rate: 0 }, firm_a: { usdc: 20_000, base: 8, rate: 700 }, firm_b: { usdc: 40_000, base: 12, rate: 900 } },
  TESOURO: { name: "Etherfuse", owns: "Brazilian government debt", investor: { usdc: 1_000, base: 0, rate: 0 }, firm_a: { usdc: 15_000, base: 10, rate: 800 }, firm_b: { usdc: 25_000, base: 15, rate: 1_000 } },
};
