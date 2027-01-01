import fs from "fs";
const w=JSON.parse(fs.readFileSync("waited.json")).filter(r=>r.usd);
const run=(cap,label,shared)=>{const Q=w.filter(r=>r.side==="LIQ"&&(shared||r.usd<=cap)).map(r=>({...r,left:r.usd,at0:0,firstT:null,lastT:null})),P=w.filter(r=>r.side==="PUR").map(r=>({...r,left:r.usd}));
const ev=[...Q.map(r=>({t:r.t,r,s:1})),...P.map(r=>({t:r.t,r,s:0}))].sort((a,b)=>a.t-b.t);
for(const e of ev)for(const o of (e.s?P:Q).filter(o=>o.t<=e.t&&o.done>e.t&&o.left>1e-6)){const x=Math.min(o.left,e.r.left);if(x<=1e-6)break;o.left-=x;e.r.left-=x;const s=e.s?e.r:o;if(e.s)s.at0+=x;s.lastT=e.t}
const S=Q.filter(r=>r.usd<=cap);
const tot=S.reduce((a,r)=>a+r.usd,0),got=S.reduce((a,r)=>a+r.usd-r.left,0),full=S.filter(r=>r.left<.01),m=full.map(r=>(r.done-r.lastT)/36e5).sort((a,b)=>a-b);
console.log(label,{n:S.length,full:full.length,fullPct:Math.round(full.length/S.length*100),any:S.filter(r=>r.usd-r.left>.01).length,fullAtOnce:S.filter(r=>r.usd-r.at0<.01).length,usd:Math.round(tot),matched:Math.round(got),pct:(got/tot*100).toFixed(1),medHoursSaved:m[m.length>>1]?.toFixed(1)})};
run(1e12,"all");run(1e6,"<=1M");run(1e5,"<=100k");run(1e4,"<=10k");run(1e3,"<=1k");
// The same sellers, when larger ones stand in the same line and take buyers first.
run(1e4,"<=10k, shared line",true);run(1e3,"<=1k, shared line",true);
const S=w.filter(r=>r.side==="LIQ");console.log("period",new Date(Math.min(...w.map(r=>r.t))).toISOString(),new Date(Math.max(...w.map(r=>r.t))).toISOString(),"sells<=10k",S.filter(r=>r.usd<=1e4).length);
