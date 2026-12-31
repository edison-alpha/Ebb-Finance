import { chromium } from "playwright-core";
const out="C:/Users/bayum/AppData/Local/Temp/claude/s/710295385702/scratchpad/ui/";
const b=await chromium.launch({channel:"chrome",args:["--enable-gpu","--use-angle=d3d11","--ignore-gpu-blocklist"]});
const p=await b.newPage({viewport:{width:1360,height:1000},deviceScaleFactor:1.5});p.on("console",m=>/error|warn/.test(m.type())&&console.log(m.text().slice(0,900)));p.on("pageerror",e=>console.log(String(e).slice(0,300)));
await p.goto("http://localhost:4000/lenders",{waitUntil:"domcontentloaded"});await p.getByText("right now would bring").waitFor({timeout:60000});
const tank=p.locator("[aria-label='Depth check'] canvas").locator("..").locator("..");
for(const [n,l,w] of [["100,000 shares","a",13000],["1,000,000 shares","b",7000]]){await p.getByRole("button",{name:n,exact:true}).click();await p.waitForTimeout(w);await tank.screenshot({path:out+"tank-"+l+".png"});}
console.log("fps",await p.evaluate(()=>new Promise(d=>{let n=0;const s=performance.now();const f=()=>{n++;performance.now()-s<2000?requestAnimationFrame(f):d(n/2)};f()})));
await b.close();
