/** A fund people can trade on Ebb. Each is our own testnet version of a real one, with its ticker and its price. */
export type Fund = { code: string; /** Who runs the real one. */ name: string; /** Its token contract. */ token: string };

/** The fund the app opens with. `mock_issuer` runs it, `mock_funds` runs the others. */
export const MAIN_FUND = "BENJI";

export type DemoBid = { usdc: number; /** Basis points taken whatever the wait. */ base: number; /** Basis points per year of waiting. */ rate: number };

type Source = { name: string; url: string; /** Has to agree with the first before a price is signed. */ check?: string };
const spiko = (code: string, foreign = false): Source => ({ name: foreign ? "Spiko, in dollars at the European Central Bank’s rate" : "Spiko", url: `https://public-api.spiko.io/v0/net-asset-values/${code}/latest`, check: "DefiLlama" });
const centrifuge: Source = { name: "Centrifuge", url: "https://api.centrifuge.io", check: "DefiLlama" };

/** Who says what a share of the real fund is worth. Our server signs that price, and the contract keeps it. */
export const priceSources: Record<string, Source> = {
  BENJI: { name: "Fixed at $1 by the fund’s own rules", url: "https://www.franklintempleton.com/" },
  USTBL: { name: "Chainlink’s feed of the fund’s price", url: "https://etherscan.io/address/0x477e363c51Ab0C4D13B22CD6B57D56d4a3Cb7Abe", check: "DefiLlama" },
  USDY: { name: "Ondo’s price contract on Ethereum", url: "https://etherscan.io/address/0xA0219AA5B31e65Bc920B5b6DFb8EdF0988121De0", check: "DefiLlama" },
  USTRY: { name: "Etherfuse", url: "https://api.etherfuse.com/lookup/bonds/cost", check: "Reflector" },
  CETES: { name: "Etherfuse", url: "https://api.etherfuse.com/lookup/bonds/cost", check: "Reflector" },
  TESOURO: { name: "Etherfuse", url: "https://api.etherfuse.com/lookup/bonds/cost", check: "Reflector" },
  WTGX: { name: "Fixed at $1 by the fund’s own rules", url: "https://www.wisdomtree.com/investments/digital-funds/money-market/wtgxx" },
  SAFO: spiko("SAFO"),
  SPKCC: spiko("SPKCC"),
  EUTBL: spiko("EUTBL", true),
  UKTBL: spiko("UKTBL", true),
  eurSAFO: spiko("eurSAFO", true),
  gbpSAFO: spiko("gbpSAFO", true),
  chfSAFO: spiko("chfSAFO", true),
  eurSPKCC: spiko("eurSPKCC", true),
  GILTS: { name: "Etherfuse", url: "https://api.etherfuse.com/lookup/bonds/cost", check: "DefiLlama" },
  EUROB: { name: "Etherfuse", url: "https://api.etherfuse.com/lookup/bonds/cost", check: "DefiLlama" },
  deJTRSY: centrifuge,
  deJAAA: centrifuge,
};

/** In this fund no test buyer pays the full price, so a visitor can watch the fund itself pay for a whole order. */
export const QUIET_FUND = "USTRY";

const full = (usdc: number): DemoBid => ({ usdc, base: 0, rate: 0 });

/** What our own test buyers keep in line: someone at full price, then two trading firms.
 *  Together they can buy everything a new test account holds. The harder a fund is to cash in, the more a firm asks for. */
export const demoLines: Record<string, { name: string; /** What such a fund owns. */ owns: string; investor: DemoBid | null; firm_a: DemoBid; firm_b: DemoBid }> = {
  BENJI: { name: "Franklin Templeton", owns: "US government debt and cash", investor: full(25_000), firm_a: { usdc: 150_000, base: 1, rate: 300 }, firm_b: { usdc: 400_000, base: 3, rate: 500 } },
  USTBL: { name: "Spiko", owns: "US Treasury bills", investor: full(20_000), firm_a: { usdc: 150_000, base: 1, rate: 320 }, firm_b: { usdc: 350_000, base: 3, rate: 520 } },
  USDY: { name: "Ondo Finance", owns: "US Treasuries and bank deposits", investor: full(20_000), firm_a: { usdc: 150_000, base: 1, rate: 350 }, firm_b: { usdc: 350_000, base: 3, rate: 550 } },
  USTRY: { name: "Etherfuse", owns: "US Treasury notes", investor: null, firm_a: { usdc: 100_000, base: 2, rate: 400 }, firm_b: { usdc: 300_000, base: 4, rate: 600 } },
  CETES: { name: "Etherfuse", owns: "Mexican government debt", investor: full(5_000), firm_a: { usdc: 40_000, base: 8, rate: 700 }, firm_b: { usdc: 80_000, base: 12, rate: 900 } },
  TESOURO: { name: "Etherfuse", owns: "Brazilian government debt", investor: full(4_000), firm_a: { usdc: 40_000, base: 10, rate: 800 }, firm_b: { usdc: 80_000, base: 15, rate: 1_000 } },
  WTGX: { name: "WisdomTree", owns: "US government debt and cash", investor: full(20_000), firm_a: { usdc: 150_000, base: 1, rate: 310 }, firm_b: { usdc: 350_000, base: 3, rate: 510 } },
  SAFO: { name: "Spiko and Amundi", owns: "Overnight swaps in dollars", investor: full(15_000), firm_a: { usdc: 120_000, base: 1, rate: 330 }, firm_b: { usdc: 300_000, base: 3, rate: 530 } },
  SPKCC: { name: "Spiko", owns: "Crypto cash-and-carry trades in dollars", investor: full(5_000), firm_a: { usdc: 80_000, base: 5, rate: 600 }, firm_b: { usdc: 260_000, base: 9, rate: 800 } },
  EUTBL: { name: "Spiko", owns: "Euro area Treasury bills", investor: full(15_000), firm_a: { usdc: 120_000, base: 3, rate: 450 }, firm_b: { usdc: 300_000, base: 6, rate: 650 } },
  UKTBL: { name: "Spiko", owns: "UK Treasury bills", investor: full(10_000), firm_a: { usdc: 120_000, base: 3, rate: 480 }, firm_b: { usdc: 320_000, base: 6, rate: 680 } },
  eurSAFO: { name: "Spiko and Amundi", owns: "Overnight swaps in euros", investor: full(10_000), firm_a: { usdc: 100_000, base: 3, rate: 460 }, firm_b: { usdc: 280_000, base: 6, rate: 660 } },
  gbpSAFO: { name: "Spiko and Amundi", owns: "Overnight swaps in pounds", investor: full(10_000), firm_a: { usdc: 100_000, base: 3, rate: 490 }, firm_b: { usdc: 330_000, base: 6, rate: 690 } },
  chfSAFO: { name: "Spiko and Amundi", owns: "Overnight swaps in Swiss francs", investor: full(5_000), firm_a: { usdc: 80_000, base: 4, rate: 500 }, firm_b: { usdc: 280_000, base: 7, rate: 700 } },
  eurSPKCC: { name: "Spiko", owns: "Crypto cash-and-carry trades in euros", investor: full(5_000), firm_a: { usdc: 80_000, base: 6, rate: 650 }, firm_b: { usdc: 260_000, base: 10, rate: 850 } },
  GILTS: { name: "Etherfuse", owns: "UK government debt", investor: full(5_000), firm_a: { usdc: 100_000, base: 5, rate: 550 }, firm_b: { usdc: 320_000, base: 9, rate: 750 } },
  EUROB: { name: "Etherfuse", owns: "Euro area government debt", investor: full(5_000), firm_a: { usdc: 80_000, base: 5, rate: 550 }, firm_b: { usdc: 260_000, base: 9, rate: 750 } },
  deJTRSY: { name: "Janus Henderson and Centrifuge", owns: "US Treasury bills", investor: full(15_000), firm_a: { usdc: 120_000, base: 2, rate: 380 }, firm_b: { usdc: 280_000, base: 5, rate: 580 } },
  deJAAA: { name: "Janus Henderson and Centrifuge", owns: "AAA-rated company loans", investor: full(5_000), firm_a: { usdc: 100_000, base: 6, rate: 600 }, firm_b: { usdc: 260_000, base: 10, rate: 800 } },
};
