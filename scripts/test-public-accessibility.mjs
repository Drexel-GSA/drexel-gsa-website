// Local exported-site regression only: runs a clean headless Chromium against web/out.
import { createServer } from "node:http";
import { createReadStream, existsSync, statSync, readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, extname, sep } from "node:path";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
const root=resolve("web/out"), axe=readFileSync("node_modules/axe-core/axe.min.js","utf8");
const types={".html":"text/html",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".woff2":"font/woff2"};
const server=createServer((req,res)=>{
  let p;try{p=resolve(root,"."+decodeURIComponent(new URL(req.url,"http://localhost").pathname));}catch{res.writeHead(400).end();return;}
  if(p!==root&&!p.startsWith(root+sep)){res.writeHead(403).end();return;}
  if(existsSync(p)&&statSync(p).isDirectory())p=join(p,"index.html");
  if(!existsSync(p)){res.writeHead(404).end();return;}
  res.setHeader("content-type",types[extname(p)]??"application/octet-stream");
  createReadStream(p).pipe(res);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port, profile=mkdtempSync(join(tmpdir(),"gsa-ui-"));
const flags=["--headless=new","--disable-gpu","--disable-dev-shm-usage","--disable-background-networking","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"];
if(process.env.CHROME_NO_SANDBOX==="1")flags.unshift("--no-sandbox");
const chrome=spawn(process.env.CHROME_PATH??"chromium",flags,{stdio:"ignore"});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let ws;
try{
  const portFile=join(profile,"DevToolsActivePort");
  for(let i=0;i<100&&!existsSync(portFile);i++)await delay(100);
  if(!existsSync(portFile))throw new Error("Chromium did not start. Set CHROME_PATH to an installed Chrome/Chromium executable.");
  const port=readFileSync(portFile,"utf8").split("\n")[0];
  const tabs=await(await fetch("http://127.0.0.1:"+port+"/json/list")).json();
  const page=tabs.find(t=>t.type==="page");
  ws=new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r,j)=>{ws.addEventListener("open",r,{once:true});ws.addEventListener("error",j,{once:true});});
  let id=0;const pending=new Map();
  ws.addEventListener("message",e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const {resolve,reject}=pending.get(m.id);pending.delete(m.id);m.error?reject(new Error(m.error.message)):resolve(m.result);}});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const key=++id;pending.set(key,{resolve,reject});ws.send(JSON.stringify({id:key,method,params}));});
  const evaluate=async(expression)=>{const r=await send("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.text);return r.result.value;};
  await send("Page.enable");await send("Runtime.enable");
  const checks=[];
  for(const width of [360,390,768,1440]){
    await send("Emulation.setDeviceMetricsOverride",{width,height:900,deviceScaleFactor:1,mobile:width<768});
    await send("Page.navigate",{url:origin+"/"});
    for(let i=0;i<100;i++){try{if(await evaluate("location.href.startsWith("+JSON.stringify(origin)+") && document.readyState==='complete'"))break;}catch{}await delay(100);}
    await evaluate("document.fonts.ready.then(()=>true)");
    await evaluate(axe);
    const result=await evaluate(`(async()=>{const a=await axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]}}); return {width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,h1:document.querySelectorAll("h1").length,missingAlt:[...document.images].filter(i=>!i.hasAttribute("alt")).length,violations:a.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>n.target)}))};})()`);
    checks.push({viewport:width,...result});
  }
  console.log(JSON.stringify(checks,null,2));
  assert.ok(checks.every(c=>c.scroll<=c.width+1),"Homepage has horizontal overflow");
  assert.ok(checks.every(c=>c.h1===1&&c.missingAlt===0),"Heading or image alt regression");
  assert.ok(checks.every(c=>!c.violations.length),"WCAG automated violations found");
}finally{
  ws?.close();chrome.kill();server.close();await delay(500);rmSync(profile,{recursive:true,force:true,maxRetries:5});
}
