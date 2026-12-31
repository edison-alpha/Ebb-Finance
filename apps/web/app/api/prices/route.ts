import { readPrices, type RealPrices } from "@/lib/prices";

export const maxDuration = 30;

const FRESH = 600;
let kept: { prices: Promise<RealPrices>; at: number } | null = null;

/** The real funds' prices on the main network. Read once for everyone, every ten minutes. */
export async function GET() {
  if (!kept || Date.now() - kept.at > FRESH * 1000) kept = { prices: readPrices(), at: Date.now() };
  const mine = kept;
  try {
    const prices = await mine.prices;
    // With a fund missing it is asked again soon.
    const whole = Object.values(prices.funds).every(Boolean);
    if (!whole && kept === mine) kept = null;
    return Response.json(prices, { headers: { "Cache-Control": `public, max-age=0, s-maxage=${whole ? FRESH : 30}${whole ? ", stale-while-revalidate=86400" : ""}` } });
  } catch {
    if (kept === mine) kept = null;
    return Response.json({ error: "The price sources did not answer." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
