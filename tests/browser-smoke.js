// Synthetic DOM/media adapter tests, not proof of YouTube's changing private APIs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const browserType=require(process.env.PLAYWRIGHT_MODULE||'playwright')[process.env.BROWSER_ENGINE||'chromium'];
(async()=>{
 const browser=await browserType.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
 try{
 const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
 await context.route('https://m.youtube.com/**',route=>route.fulfill({contentType:'text/html',body:`<!doctype html><meta name=viewport content="width=device-width"><div id="player"><div id="movie_player" class="html5-video-player" style="width:380px;height:210px;background:#222"><video class="html5-main-video"></video><button class="ytp-subtitles-button" aria-pressed="false">CC</button></div></div><div id=quality-menu><div class=ytp-menuitem role=menuitemradio><span class=ytp-menuitem-label>720p</span></div><div class=ytp-menuitem role=menuitemradio><span class=ytp-menuitem-label>Auto</span></div></div><select data-bmy-speed><option>1</option><option>1.5</option></select><a href="/watch?v=next">Next</a><div style="height:2500px">Feed fixture</div><script>document.querySelector('button').onclick=e=>e.currentTarget.setAttribute('aria-pressed',e.currentTarget.getAttribute('aria-pressed')==='true'?'false':'true');document.querySelector('select').onchange=e=>document.querySelector('video').playbackRate=+e.target.value;movie_player.getPlaybackQuality=()=>"hd720";movie_player.getAvailableQualityLevels=()=>['hd2160','hd720','large'];window.qualityCalls=[];movie_player.setPlaybackQualityRange=(q)=>qualityCalls.push(q)</script>`}));
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('https://m.youtube.com/');
 await page.evaluate(()=>{
   window.mutationCount=0;const OriginalObserver=MutationObserver;window.MutationObserver=class extends OriginalObserver{constructor(cb){super((...args)=>{mutationCount++;cb(...args);});}};const listeners=[];window.saved={settings:{speed:1.25,quality:'1080'}};
   window.browser={storage:{local:{get:async()=>structuredClone(saved),set:async patch=>{const old=saved.settings;Object.assign(saved,patch);for(const fn of listeners)fn({settings:{oldValue:old,newValue:patch.settings}},'local');}},onChanged:{addListener:f=>listeners.push(f)}}};
 });
 await page.addStyleTag({path:path.resolve('player.css')});await page.addScriptTag({path:path.resolve('src/core.js')});await page.addScriptTag({path:path.resolve('app.js')});
 await page.waitForFunction(()=>document.querySelector('video').playbackRate===1.25);
 await page.waitForFunction(()=>document.querySelector('a[href="/watch?v=next"]').target==='_blank');
 await page.evaluate(()=>{window.nativeNavigationCalls=0;window.originalFeed=document.querySelector('a[href="/watch?v=next"]');originalFeed.addEventListener('click',()=>nativeNavigationCalls++);});
 const [newVideoTab]=await Promise.all([context.waitForEvent('page'),page.getByRole('link',{name:'Next',exact:true}).click()]);await newVideoTab.waitForLoadState();assert.equal(newVideoTab.url(),'https://m.youtube.com/watch?v=next');assert.equal(page.url(),'https://m.youtube.com/');assert.equal(await page.evaluate(()=>originalFeed.isConnected&&nativeNavigationCalls===0),true);assert.equal(await newVideoTab.evaluate(()=>window.opener),null);await newVideoTab.close();
 await page.evaluate(()=>browser.storage.local.set({settings:{...saved.settings,feedNewTab:false}}));await page.waitForFunction(()=>!originalFeed.hasAttribute('target'));assert.equal(await page.evaluate(()=>originalFeed.hasAttribute('rel')),false);
 await page.evaluate(()=>{document.body.insertAdjacentHTML('beforeend','<a id="dynamic-feed" href="/watch?v=dynamic">Dynamic</a><a id="explicit-target" href="/watch?v=explicit" target="named">Explicit</a><a id="external-link" href="https://example.com/watch?v=external">External</a>');return browser.storage.local.set({settings:{...saved.settings,feedNewTab:true}});});await page.waitForFunction(()=>document.getElementById('dynamic-feed').target==='_blank');assert.equal(await page.locator('#explicit-target').getAttribute('target'),'named');assert.equal(await page.locator('#external-link').getAttribute('target'),null);


 assert.equal(await page.evaluate(()=>qualityCalls.at(-1)),'hd720');
 await page.locator('[data-bmy-speed]').focus();await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');await page.waitForFunction(()=>saved.settings.speed===1.5);
 // A native speed control can change the media rate without matching a known menu selector.
 await page.evaluate(()=>{document.querySelector('video').playbackRate=1.7;});
 await page.waitForFunction(()=>saved.settings.speed===1.7);
 await page.click('.ytp-subtitles-button');await page.waitForFunction(()=>saved.settings.captions===true);
 await page.click('.ytp-subtitles-button');await page.waitForFunction(()=>saved.settings.captions===false);
 await page.evaluate(()=>{history.pushState({},'', '/watch?v=other');document.dispatchEvent(new Event('yt-navigate-finish'));document.querySelector('video').playbackRate=1;});
 await page.waitForFunction(()=>document.querySelector('video').playbackRate===1.7,{},{timeout:3000});
 await page.evaluate(()=>{document.body.insertAdjacentHTML('beforeend','<div id="related"><a href="/watch?v=recommended">Recommended</a></div>');return browser.storage.local.set({settings:{...saved.settings,recommendationNewTab:true}});});
 await page.waitForFunction(()=>document.querySelector('#related a').target==='_blank');
 assert.equal(await page.evaluate(()=>originalFeed.target),'');
 await page.locator('#quality-menu').getByText('720p',{exact:true}).click();await page.waitForFunction(()=>saved.settings.quality==='720');
 await page.locator('#quality-menu').getByText('Auto',{exact:true}).click();await page.waitForFunction(()=>saved.settings.quality==='auto');assert.equal(await page.evaluate(()=>qualityCalls.at(-1)),'auto');
 await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=32;canvas.height=32;window.testCanvas=canvas;window.testStream=canvas.captureStream(10);const v=document.querySelector('video');v.srcObject=testStream;v.muted=true;canvas.getContext('2d').fillRect(0,0,32,32);return v.play();});
 await page.waitForFunction(()=>!document.querySelector('video').paused);
 await context.setOffline(true);await page.getByText('Waiting for network',{exact:true}).waitFor();assert.equal(await page.$eval('video',v=>v.paused),true);
 await context.setOffline(false);await page.waitForFunction(()=>!document.querySelector('video').paused);assert.equal(await page.locator('.bmy-recovery').count(),0);
 await page.evaluate(()=>document.querySelector('video').pause());await context.setOffline(true);await context.setOffline(false);await page.waitForTimeout(100);assert.equal(await page.$eval('video',v=>v.paused),true);
 await page.evaluate(()=>document.querySelector('video').play());await context.setOffline(true);await page.getByRole('button',{name:'Cancel',exact:true}).click();await context.setOffline(false);await page.waitForTimeout(100);assert.equal(await page.$eval('video',v=>v.paused),true);
 // Pointer fixture uses same gesture event stream without native scrolling interception.
 await page.dispatchEvent('#movie_player','pointerdown',{pointerType:'touch',pointerId:1,clientX:100,clientY:50});
 await page.dispatchEvent('#movie_player','pointerup',{pointerType:'touch',pointerId:1,clientX:110,clientY:160});
 await page.evaluate(()=>browser.storage.local.set({settings:{...saved.settings,enabled:false}}));await page.waitForTimeout(200);
 await page.evaluate(()=>document.querySelector('video').playbackRate=1);await page.waitForTimeout(200);assert.equal(await page.$eval('video',v=>v.playbackRate),1);
 await page.waitForTimeout(300);const count=await page.evaluate(()=>mutationCount);await page.waitForTimeout(500);assert.equal(await page.evaluate(()=>mutationCount),count,'No idle observer churn');await page.screenshot({path:'/tmp/bmy-smoke.png'});assert.deepEqual(errors,[]);

 // Independent filters: preserve ordinary cards; dynamic additions and route changes.
 await page.evaluate(()=>{history.pushState({},'', '/');document.body.insertAdjacentHTML('beforeend','<div id="filter-fixture"><ytd-reel-shelf-renderer id="short-home">Shorts</ytd-reel-shelf-renderer><ytd-guide-entry-renderer id="short-nav"><a href="/shorts">Shorts</a></ytd-guide-entry-renderer><ytd-rich-item-renderer id="member"><span class="badge-style-type-members-only">Member</span></ytd-rich-item-renderer><ytd-rich-item-renderer id="ordinary">Ordinary mentions members only</ytd-rich-item-renderer><ytd-post-renderer id="community">Post</ytd-post-renderer></div>');return browser.storage.local.set({settings:{...saved.settings,enabled:true,hideMembers:true}});});
 await page.waitForFunction(()=>document.querySelector('#member.bmy-filtered'));
 assert.equal(await page.locator('#ordinary.bmy-filtered, #community.bmy-filtered, #short-home.bmy-filtered, .bmy-quick-controls, .bmy-mini, .bmy-channel-layout').count(),0);
 // Shorts has its own speed, preserves normal speed, and only uses recognized next UI.
 await page.evaluate(()=>{history.pushState({},'', '/shorts/fixture');document.body.insertAdjacentHTML('beforeend','<ytd-shorts><div id="navigation-button-down"><button id="next-short">Next short</button></div></ytd-shorts>');window.nextClicks=0;document.getElementById('next-short').onclick=()=>nextClicks++;const v=document.querySelector('video');v.srcObject=null;v.loop=true;document.dispatchEvent(new Event('yt-navigate-finish'));return browser.storage.local.set({settings:{...saved.settings,shortsSpeedEnabled:true,shortsSpeed:1.75,shortsAutoScroll:true}});});
 await page.waitForFunction(()=>document.querySelector('video').playbackRate===1.75&&!document.querySelector('video').loop);assert.equal(await page.evaluate(()=>saved.settings.speed),1.7);
 await page.evaluate(()=>{const v=document.querySelector('video');Object.defineProperty(v,'ended',{configurable:true,value:true});v.dispatchEvent(new Event('ended'));});assert.equal(await page.evaluate(()=>nextClicks),1);
 await page.evaluate(()=>document.querySelector('video').dispatchEvent(new Event('ended')));assert.equal(await page.evaluate(()=>nextClicks),1,'Duplicate end must not advance twice');
 await page.evaluate(()=>{document.querySelector('video').dispatchEvent(new Event('playing'));document.body.insertAdjacentHTML('beforeend','<ytd-engagement-panel-section-list-renderer style="display:block" target-id="engagement-panel-comments-section" visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED">Comments</ytd-engagement-panel-section-list-renderer>');document.querySelector('video').dispatchEvent(new Event('ended'));});assert.equal(await page.evaluate(()=>nextClicks),1,'Open comments block advance');
 await page.evaluate(()=>{document.querySelector('ytd-engagement-panel-section-list-renderer').remove();document.body.insertAdjacentHTML('beforeend','<ytm-engagement-panel class="is-shorts-style" style="display:block">Mobile comments</ytm-engagement-panel>');document.querySelector('video').dispatchEvent(new Event('ended'));});assert.equal(await page.evaluate(()=>nextClicks),1,'Mobile comments block enabled next control');

 await page.evaluate(()=>browser.storage.local.set({settings:{...saved.settings,shortsAutoScroll:false}}));await page.waitForFunction(()=>document.querySelector('video').loop);
 await page.evaluate(()=>{document.querySelector('ytd-shorts').remove();document.querySelector('ytm-engagement-panel').remove();document.body.insertAdjacentHTML('beforeend','<shorts-page><button class="ytShortsCarouselShortsA11yNavButton" aria-label="Next video">Next</button></shorts-page>');document.querySelector('shorts-page button').onclick=()=>nextClicks++;return browser.storage.local.set({settings:{...saved.settings,shortsAutoScroll:true}});});await page.waitForFunction(()=>!document.querySelector('video').loop);await page.evaluate(()=>document.querySelector('video').dispatchEvent(new Event('ended')));assert.equal(await page.evaluate(()=>nextClicks),2,'Observed mobile next selector advances');

 await page.evaluate(()=>browser.storage.local.set({settings:{...saved.settings,enabled:false}}));await page.waitForFunction(()=>!document.querySelector('.bmy-filtered')&&!document.getElementById('bmy-end-time'));assert.deepEqual(errors,[]);
 const popup=await context.newPage();await popup.route('https://extension.test/**',route=>{const name=new URL(route.request().url()).pathname.slice(1)||'popup.html';if(!['popup.html','popup.js','popup.css','src/core.js'].includes(name))return route.abort();return route.fulfill({contentType:name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html',body:fs.readFileSync(name,'utf8')});});
 await popup.addInitScript(()=>{window.saved={settings:{speed:1.25}};window.failSave=false;window.browser={storage:{onChanged:{addListener(){}},local:{get:async()=>structuredClone(saved),set:async patch=>{if(failSave)throw Error('storage full');Object.assign(saved,patch);}}}};});
 await popup.goto('https://extension.test/popup.html');await popup.waitForFunction(()=>document.getElementById('speed').value==='1.25');await popup.evaluate(()=>saved.settings.speed=2);
 await popup.locator('#enabled').uncheck();await popup.waitForFunction(()=>saved.settings.enabled===false);assert.equal(await popup.evaluate(()=>saved.settings.speed),2);
 await popup.evaluate(()=>failSave=true);await popup.locator('#enabled').check();await popup.getByText('Could not save. Please try again.',{exact:true}).waitFor();
 console.log('PASS browser fixture: persisted speed, captions on/off, quality cap, SPA replacement, disabled native behavior, manual quality/Auto, reconnect resume, manual-pause preservation and Cancel. Not a live YouTube/Android test.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
