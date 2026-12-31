import { chromium } from "playwright-core";
const S=process.argv[2]; const b=await chromium.launch({channel:"chrome"});
for (const [n,w,h] of [["d",1360,900],["m",390,844]]) {
  const p=await (await b.newContext({viewport:{width:w,height:h},hasTouch:n==="m"})).newPage();
  p.on("console",m=>m.type()==="error"&&console.log(n,m.text().slice(0,300))); p.on("pageerror",e=>console.log(n,String(e).slice(0,300)));
  const go=async(u)=>{await p.goto("http://localhost:4000"+u,{waitUntil:"domcontentloaded",timeout:90000});await p.waitForTimeout(9000)};
  await go("/fund/CETES"); await p.screenshot({path:`${S}/${n}-fund.png`,fullPage:true});
  console.log(n,"overflow",await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth));
  await go("/home"); 
  if(n==="d"){await p.getByRole("region",{name:"Funds"}).getByRole("button",{name:/^USTRY/}).hover();await p.waitForTimeout(700);}
  await p.screenshot({path:`${S}/${n}-home.png`});
  await go("/exit"); await p.getByRole("button",{name:/^Fund:/}).click(); await p.waitForTimeout(600);
  if(n==="d"){await p.getByRole("dialog").getByRole("button",{name:/^USDY/}).hover();await p.waitForTimeout(700);}
  await p.screenshot({path:`${S}/${n}-pick.png`});
  await p.keyboard.press("Escape"); await p.waitForTimeout(400); await p.getByText(/^1 \w+, full price/).click(); await p.waitForTimeout(700);
  await p.screenshot({path:`${S}/${n}-trade.png`,fullPage:true});
}
await b.close();
