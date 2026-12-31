import { type Deployment, Ebb, type LastSale, lastSale } from "@ebb/sdk";
import deployment from "@ebb/sdk/deployment.json";

export const maxDuration = 30;

const FRESH = 30;
const ebb = new Ebb(deployment as Deployment);
let kept: { sale: Promise<LastSale | null>; at: number } | null = null;

/** The newest sale on Ebb, from the network's own record. Read once for everyone, every half minute. */
export async function GET() {
  if (!kept || Date.now() - kept.at > FRESH * 1000) kept = { sale: lastSale(ebb), at: Date.now() };
  const mine = kept;
  try {
    return Response.json(await mine.sale, { headers: { "Cache-Control": `public, max-age=0, s-maxage=${FRESH}, stale-while-revalidate=3600` } });
  } catch {
    if (kept === mine) kept = null;
    return Response.json({ error: "Stellar’s test network did not answer." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
