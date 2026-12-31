import { createServer, type IncomingMessage } from "node:http";
import deployment from "@ebb/sdk/deployment.json" with { type: "json" };
import { type Deployment, Ebb, EbbError, MAIN_FUND } from "@ebb/sdk";
import { Keeper } from "./keeper.ts";
import { Store } from "./store.ts";

const PORT = Number(process.env.PORT ?? 4100);
const EVERY = 45_000;
const RESERVE_EVERY = 120_000;
/** Sites that may call this from a browser. */
const origins = (process.env.EBB_ORIGINS ?? "http://localhost:4000").split(",");
const MEETS_PER_MINUTE = 10;

const ebb = new Ebb(deployment as Deployment);
const store = new Store(process.env.EBB_DB ?? "ebb.db");
const keeper = new Keeper(ebb, store);
const { book } = ebb.at.contracts;

let meets: number[] = [];

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function body(req: IncomingMessage): Promise<Record<string, unknown>> {
  let text = "";
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 1_000) throw new HttpError(413, "Too much text.");
  }
  try {
    const value = JSON.parse(text);
    if (value && typeof value === "object") return value;
  } catch {}
  throw new HttpError(400, "Send JSON.");
}

async function answer(req: IncomingMessage): Promise<unknown> {
  const url = new URL(req.url ?? "/", "http://api");
  const route = `${req.method} ${url.pathname}`;
  if (route === "GET /health") {
    const { problems, lastRun, reserve } = keeper;
    return { ok: !Object.keys(problems).length && !reserve?.low, lastRun, problems, reserve, book };
  }
  if (route === "GET /trades") {
    const account = url.searchParams.get("account") ?? "";
    if (!/^G[A-Z2-7]{55}$/.test(account)) throw new HttpError(400, "Give an account that starts with G.");
    await keeper.index();
    return ebb.trades(store.events(book, account), account);
  }
  if (route === "POST /demo/meet") {
    const { side, id, fund = MAIN_FUND } = await body(req);
    if ((side !== "sell" && side !== "buy") || typeof id !== "string" || !/^\d{1,18}$/.test(id)) throw new HttpError(400, "Give a side and an order.");
    if (!ebb.at.funds.some((f) => f.code === fund)) throw new HttpError(400, "This fund is not listed on Ebb.");
    const now = Date.now();
    meets = meets.filter((t) => t > now - 60_000);
    if (meets.length >= MEETS_PER_MINUTE) throw new HttpError(429, "Many people are trying this. Wait a minute.");
    meets.push(now);
    return keeper.meet(side, id, fund as string);
  }
  throw new HttpError(404, "There is nothing here.");
}

const server = createServer(async (req, res) => {
  const { origin } = req.headers;
  if (origin && origins.includes(origin)) {
    res.setHeader("access-control-allow-origin", origin);
    res.setHeader("access-control-allow-headers", "content-type");
  }
  res.setHeader("vary", "origin");
  if (req.method === "OPTIONS") return void res.writeHead(204).end();
  let status = 200;
  let value: unknown;
  try {
    value = await answer(req);
  } catch (e) {
    status = e instanceof HttpError ? e.status : e instanceof EbbError ? 409 : 500;
    if (status === 500) console.error(e);
    value = { error: status === 500 ? "Something went wrong here." : (e as Error).message, code: e instanceof EbbError ? e.code : undefined };
  }
  res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(value));
});

server.listen(PORT, process.env.HOST, () => console.log(`Ebb API on http://localhost:${PORT}`));
void keeper.tick();
void keeper.topUp();
const timers = [setInterval(() => void keeper.tick(), EVERY), setInterval(() => void keeper.topUp(), RESERVE_EVERY)];

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    timers.forEach(clearInterval);
    server.close(() => {
      store.close();
      process.exit(0);
    });
  });
}
