// Run after npm run build. Check actual HTML tags, not serialized Next hydration code.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const markup=(name)=>readFileSync(new URL("../web/out/"+name,import.meta.url),"utf8").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"");
const home=markup("index.html"),portal=markup("portal/index.html");
for(const tag of ["header","footer"]) {
 const regex=new RegExp("<"+tag+"(?:\\s|>)","i");
 assert.match(home,regex,"Public home must retain its "+tag);
 assert.doesNotMatch(portal,regex,"Portal must not render public "+tag);
}
console.log("PASS: public home header/footer retained, portal public chrome absent.");
