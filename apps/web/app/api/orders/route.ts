import { type FundLine, readFundLine } from "@ebb/sdk/orders";

export const maxDuration = 30;

const FRESH = 120;
let kept: { line: Promise<FundLine>; at: number } | null = null;

/** Who waits for BENJI on the main network. Read once for everyone, every two minutes. */
export async function GET() {
  if (!kept || Date.now() - kept.at > FRESH * 1000) kept = { line: readFundLine(), at: Date.now() };
  const mine = kept;
  try {
    return Response.json(await mine.line, { headers: { "Cache-Control": `public, max-age=0, s-maxage=${FRESH}, stale-while-revalidate=3600` } });
  } catch {
    if (kept === mine) kept = null;
    return Response.json({ error: "Stellar's public API did not answer." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
