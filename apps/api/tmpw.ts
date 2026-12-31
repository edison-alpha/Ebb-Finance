import deployment from "@ebb/sdk/deployment.json" with { type: "json" };
import { type Deployment, Ebb } from "@ebb/sdk";
import { lastNav } from "./src/nav.ts";
const e=new Ebb(deployment as Deployment);
console.log((await Promise.all(e.at.funds.map(async({code})=>code+" "+Number((await lastNav(e.in(code))).price)/1e7))).join("  "));
