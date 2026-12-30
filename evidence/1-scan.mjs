import fs from "fs";
const I="GBHNGLLIE3KWGKCHIKMHJ5HVZHYIK7WTBE4QF5PLAKL4CJGSEU7HZIW5",H="https://horizon.stellar.org";
let reqs=0;const t0=Date.now();
const get=async u=>{for(let i=0;i<6;i++){try{reqs++;const r=await fetch(u,{signal:AbortSignal.timeout(20000)});if(r.ok)return r.json();await new Promise(s=>setTimeout(s,1500*(i+1)))}catch{}}throw Error("fail")};
const now=(await get(`${H}/ledgers?order=desc&limit=1`))._embedded.records[0];
const DAYS=120, start=await (async()=>{let s=now.sequence-DAYS*86400/6;for(let i=0;i<4;i++){s=Math.round(s);const l=await get(`${H}/ledgers/${s}`);const err=(Date.parse(l.closed_at)-(Date.parse(now.closed_at)-DAYS*864e5))/1000;if(Math.abs(err)<3600)break;s-=err/5.6}return Math.round(s)})();
const N=48,step=(now.sequence-start)/N,out=[];let scanned=0,failed=0;
const jobs=[...Array(N).keys()];
await Promise.all([...Array(8)].map(async()=>{while(jobs.length){const k=jobs.shift();let cur=(BigInt(Math.round(start+k*step))<<32n).toString();const end=BigInt(Math.round(start+(k+1)*step))<<32n;
 try{for(;;){const a=(await get(`${H}/accounts/${I}/transactions?limit=200&order=asc&cursor=${cur}`))._embedded.records;let done=a.length<200;
  for(const t of a){if(BigInt(t.paging_token)>=end){done=true;break}scanned++;if(t.successful&&t.memo&&!t.memo.startsWith("DIVR"))out.push([t.created_at,t.memo,t.hash,t.operation_count])}
  if(done)break;cur=a.at(-1).paging_token}}catch{failed++}}}));
fs.writeFileSync("benji.json",JSON.stringify(out));
const c={};for(const [,m] of out){const k=m.replace(/\|[^|]*$/,"|*").replace(/\d+/g,"N");c[k]=(c[k]||0)+1}
console.log({scanned,failed,reqs,sec:(Date.now()-t0)/1000,kept:out.length});console.log(Object.entries(c).sort((a,b)=>b[1]-a[1]).slice(0,25));
