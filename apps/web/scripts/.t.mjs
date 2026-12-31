import { chromium } from "playwright-core";
const b=await chromium.launch({channel:"chrome"}),o=process.argv[2];
const p=await b.newPage({viewport:{width:1440,height:900}});p.on("pageerror",e=>console.log("ERR",e.message));p.on("console",m=>m.type()==="error"&&console.log(m.text().slice(0,300)));
await p.goto("http://localhost:4000/brand",{timeout:40000});await p.waitForTimeout(1800);
await p.getByRole("navigation",{name:"On this page"}).getByRole("link",{name:"Rules"}).click();await p.waitForTimeout(2600);await p.screenshot({path:o+"/m-rules.png"});
await p.getByRole("navigation",{name:"Footer"}).getByRole("link",{name:"Safety rules"}).click();await p.waitForURL("**/#safety");console.log("footer ok",p.url());
await p.goto("http://localhost:4000/brand#story");await p.waitForTimeout(1500);await p.getByRole("button",{name:/^Left/}).hover();await p.waitForTimeout(500);await p.screenshot({path:o+"/m-story.png"});await b.close();
