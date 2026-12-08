// Real media in two browser pages; runtime message delivery is simulated, not a packaged Firefox test.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const browserType=require(process.env.PLAYWRIGHT_MODULE||'playwright')[process.env.BROWSER_ENGINE||'chromium'];
(async()=>{
 const engine=await browserType.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
 try{
 const context=await engine.newContext();await context.route('https://m.youtube.com/**',r=>r.fulfill({contentType:'text/html',body:'<div id="movie_player" class="html5-video-player"><video class="html5-main-video" muted></video></div>'}));
 const pages=new Map(),tokens=new Map(),state={};let receive;
 vm.runInNewContext(fs.readFileSync('background.js','utf8'),{URL,Promise,browser:{storage:{session:{get:async()=>structuredClone(state),set:async p=>Object.assign(state,p)}},runtime:{onMessage:{addListener:f=>receive=f}},tabs:{sendMessage:async(id,msg)=>pages.get(id).evaluate(msg=>{for(const fn of window.messageListeners)fn(msg);},msg)}}});
 for(const id of [1,2]){
  const page=await context.newPage();pages.set(id,page);await page.exposeFunction('relay',message=>{tokens.set(id,message.token);return receive(message,{tab:{id},frameId:0,url:page.url()});});await page.goto('https://m.youtube.com/watch?v='+id);
  await page.evaluate(()=>{window.messageListeners=[];window.browser={runtime:{sendMessage:m=>window.relay(m),onMessage:{addListener:f=>messageListeners.push(f)}},storage:{local:{get:async()=>({settings:{}}),set:async()=>{}},onChanged:{addListener:()=>{}}}};});
  await page.evaluate(fs.readFileSync('src/core.js','utf8'));await page.evaluate(fs.readFileSync('app.js','utf8'));
  await page.evaluate(()=>{const c=document.createElement('canvas');c.width=32;c.height=32;window.canvas=c;window.stream=c.captureStream(10);document.querySelector('video').srcObject=stream;});
 }
 const [a,b]=[pages.get(1),pages.get(2)];const play=p=>p.evaluate(()=>{canvas.getContext('2d').fillRect(0,0,32,32);return document.querySelector('video').play();});
 await play(a);await a.waitForFunction(()=>!document.querySelector('video').paused);await new Promise(r=>setTimeout(r,150));const stale=tokens.get(1);assert(stale);
 await play(b);await a.waitForFunction(()=>document.querySelector('video').paused);assert.equal(await b.$eval('video',v=>v.paused),false);
 await play(a);await b.waitForFunction(()=>document.querySelector('video').paused);await a.evaluate(token=>messageListeners.forEach(fn=>fn({type:'bmy-pause-prior',token})),stale);assert.equal(await a.$eval('video',v=>v.paused),false,'Delayed old-session pause must not stop newer playback');
 await a.evaluate(()=>document.querySelector('video').pause());await new Promise(r=>setTimeout(r,150));assert.equal(await b.$eval('video',v=>v.paused),true,'Never resume previous tab automatically');
 console.log('PASS two-page media/runtime simulation: new playing tab pauses previous, stale session ignored, no auto-resume. Packaged Firefox/Android still needs acceptance testing.');
 }finally{await engine.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
