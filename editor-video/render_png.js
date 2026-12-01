const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const items=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});
for(const it of items){await p.setContent('<!doctype html><meta charset="utf-8">'+it.html,{waitUntil:'networkidle'});await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:it.out,omitBackground:true});}
await b.close();})();
