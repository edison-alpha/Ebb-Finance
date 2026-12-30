import fs from "fs";
const H="https://horizon.stellar.org",rows=JSON.parse(fs.readFileSync("benji.json")).map(([t,m,h])=>({t:Date.parse(t),m,h})).sort((a,b)=>a.t-b.t);
const req=new Map(),set=new Map();
for(const r of rows){const s=r.m.match(/^NAV [\d.]+\|(PUR|LIQFL|LIQ)\|BENJI\|([^|]+)$/),q=r.m.match(/^(PUR|LIQFL|LIQ)\|BENJI\|([^|]+)$/);
 if(s)set.set(s[1].slice(0,3)+s[2],r);else if(q&&!req.has(q[1].slice(0,3)+q[2]))req.set(q[1].slice(0,3)+q[2],{...r,side:q[1].slice(0,3)})}
const list=[...req].map(([k,r])=>({k,...r,done:set.get(k)?.t??null}));
const waited=list.filter(r=>r.done&&r.done-r.t>3e5), get=async u=>{for(let i=0;i<5;i++){try{const r=await fetch(u,{signal:AbortSignal.timeout(15000)});if(r.ok)return r.json()}catch{}await new Promise(s=>setTimeout(s,1200*(i+1)))}return null};
const q=[...waited];let bad=0;await Promise.all([...Array(8)].map(async()=>{while(q.length){const r=q.shift();const j=await get(`${H}/transactions/${r.h}/operations?limit=20`);const o=j?._embedded.records.find(o=>o.type==="create_claimable_balance"||(o.type==="payment"&&/BENJI|USDPEND/.test(o.asset_code)));if(!o){bad++;continue}r.usd=+o.amount}}));
fs.writeFileSync("waited.json",JSON.stringify(waited));
const side=s=>list.filter(r=>r.side===s),w=s=>waited.filter(r=>r.side===s&&r.usd);const sum=a=>a.reduce((x,r)=>x+r.usd,0);const med=a=>a.sort((x,y)=>x-y)[a.length>>1];
for(const s of ["LIQ","PUR"])console.log(s,{requests:side(s).length,unsettled:side(s).filter(r=>!r.done).length,waited:w(s).length,usd:Math.round(sum(w(s))),medianUsd:med(w(s).map(r=>r.usd)),medianWaitH:(med(w(s).map(r=>r.done-r.t))/36e5).toFixed(1)});
// Two requests can meet when both are waiting at the same moment. FIFO, partial fills allowed.
const S=w("LIQ").map(r=>({...r,left:r.usd,first:null})),P=w("PUR").map(r=>({...r,left:r.usd}));
const ev=[...S.map(r=>({t:r.t,r,s:1})),...P.map(r=>({t:r.t,r,s:0}))].sort((a,b)=>a.t-b.t);let vol=0,instant=0;const saved=[];
for(const e of ev){const other=(e.s?P:S).filter(o=>o.t<=e.t&&o.done>e.t&&o.left>1e-6);for(const o of other){const x=Math.min(o.left,e.r.left);if(x<=1e-6)break;o.left-=x;e.r.left-=x;vol+=x;if(e.s)instant+=x;const sell=e.s?e.r:o;saved.push([x,(sell.done-e.t)/36e5])}}
const full=S.filter(r=>r.left<0.01),any=S.filter(r=>r.left<r.usd-0.01);
const wins=new Set(S.map(r=>r.done)).size;
console.log({sellersWaited:S.length,overlapAnyBuyer:S.filter(s=>P.some(p=>p.t<s.done&&p.done>s.t)).length,fullyMatched:full.length,partlyOrFully:any.length,matchedUsd:Math.round(vol),shareOfSellUsd:(vol/sum(S)*100).toFixed(1)+"%",shareOfBuyUsd:(vol/sum(P)*100).toFixed(1)+"%",matchedAtOnceUsd:Math.round(instant),bad,noAmount:waited.length-S.length-P.length});
const top=a=>a.map(r=>r.usd).sort((x,y)=>y-x).slice(0,6).map(Math.round);console.log("top sells",top(S),"top buys",top(P));
const small=S.filter(r=>r.usd<1e5);console.log("sells <100k:",small.length,"full",small.filter(r=>r.left<0.01).length,"any",small.filter(r=>r.left<r.usd-.01).length);
