/* Firefox watch-page overlay. Uses same-origin pages, never strips framing headers. */
(() => {
 'use strict';
 const NAME='bmy-watch-overlay', MESSAGE='bmy-overlay-v1';
 const child=window.top!==window && window.name===NAME;
 if(window.top!==window&&!child)return;
 let enabled=false,frame=null,box=null,expanded=false,entry=false,exiting=false,skipPop=false,queueActive=false;
 const originalOrigin=location.origin;
 const isVideo=url=>url.origin===originalOrigin&&((url.pathname==='/watch'&&!!url.searchParams.get('v'))||/^\/shorts\/[A-Za-z0-9_-]+/.test(url.pathname));
 function urlOf(value){try{return new URL(value,location.href);}catch{return null;}}
 function emit(action,url){parent.postMessage({type:MESSAGE,action,url},originalOrigin);}
 function render(){if(!box)return;frame?.contentWindow?.postMessage({type:MESSAGE,action:'layout',mini:!expanded,queueActive},originalOrigin);box.classList.toggle('bmy-overlay-mini',!expanded);box.querySelector('[data-bmy-restore]').hidden=expanded;box.querySelector('[data-bmy-minimize]').hidden=!expanded;}
 function expand(){if(!box)return;expanded=true;if(!entry){history.pushState({...history.state,bmyOverlay:true},'',location.href);entry=true;}render();}
 function minimize(){if(!box)return;expanded=false;render();if(entry){entry=false;skipPop=true;history.back();}}
 function destroy(){box?.remove();box=null;frame=null;expanded=false;}
 function close(){window.dispatchEvent(new Event('bmy-overlay-manual'));destroy();if(entry){entry=false;skipPop=true;history.back();}}
 function open(url,options={}){
  if(typeof url==='string')url=urlOf(url);if(!url||!isVideo(url))return;
  const wasMini=!!box&&!expanded;
  if(!box){
   box=document.createElement('section');box.className='bmy-watch-overlay';box.setAttribute('aria-label','YouTube video overlay');
   const bar=document.createElement('div');bar.className='bmy-overlay-bar';
   for(const [key,text,fn] of [['minimize','↓ Minimize',minimize],['restore','↑ Expand',expand],['close','× Close',close]]){const b=document.createElement('button');b.dataset['bmy'+key[0].toUpperCase()+key.slice(1)]='';b.textContent=text;b.addEventListener('click',fn);bar.append(b);}
   frame=document.createElement('iframe');frame.name=NAME;frame.title='YouTube watch page';frame.allow='autoplay; fullscreen; picture-in-picture';frame.setAttribute('allowfullscreen','');
   box.append(bar,frame);document.documentElement.append(box);frame.src=url.href;
   frame.addEventListener('load',()=>{render();try{if(frame.contentWindow.location.origin!==originalOrigin)throw Error();}catch{box?.querySelector('.bmy-overlay-bar')?.setAttribute('data-error','This page could not be framed. Close and use a new tab.');}});
  } else {try{frame.contentWindow.location.replace(url.href);}catch{frame.src=url.href;}}
  if(!(options.keepMinimized&&wasMini))expand();
 }
 function topNavigation(url){if(!url||!['https:','http:'].includes(url.protocol))return;window.dispatchEvent(new Event('bmy-overlay-manual'));exiting=true;destroy();if(entry){entry=false;let done=false;const navigate=()=>{if(done)return;done=true;location.assign(url.href);};window.addEventListener('popstate',navigate,{once:true});history.back();setTimeout(navigate,500);}else location.assign(url.href);}
 if(!child){
  window.BMYOverlay={open,setQueueActive(value){queueActive=!!value;render();}};
  window.addEventListener('popstate',()=>{if(exiting)return;if(skipPop){skipPop=false;return;}if(box&&expanded){expanded=false;entry=false;render();}else if(box){destroy();}});
  window.addEventListener('message',e=>{if(e.origin!==originalOrigin||e.source!==frame?.contentWindow||e.data?.type!==MESSAGE)return;const u=urlOf(e.data.url);if(e.data.action==='ended')window.dispatchEvent(new Event('bmy-overlay-ended'));if(e.data.action==='video'&&u&&isVideo(u)){window.dispatchEvent(new Event('bmy-overlay-manual'));open(u);}if(e.data.action==='navigate'&&u)topNavigation(u);});
 } else {
  document.addEventListener('ended',e=>{if(e.target instanceof HTMLVideoElement&&!document.querySelector('.ad-showing,.ad-interrupting')){if(queueActive)e.stopImmediatePropagation();emit('ended',location.href);}},true);
  window.addEventListener('message',e=>{if(e.source!==parent||e.origin!==originalOrigin||e.data?.type!==MESSAGE||e.data.action!=='layout')return;queueActive=!!e.data.queueActive;document.documentElement.classList.toggle('bmy-framed-mini',!!e.data.mini);});
  // Within our owned frame only, keep one watch history entry. Firefox content
  // scripts export into the page compartment so YouTube SPA updates obey this.
  const page=(typeof exportFunction==='function'&&window.wrappedJSObject)||window, h=page.history, push=h.pushState, replace=h.replaceState;
  function pushReplacement(state,title,url){const u=urlOf(url||location.href);if(u&&isVideo(u))return replace.call(h,state,title,url);return push.call(h,state,title,url);}
  try{h.pushState=typeof exportFunction==='function'?exportFunction(pushReplacement,page):pushReplacement;}catch{}
 }
 document.addEventListener('click',event=>{
  if(!enabled||event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  const a=event.target.closest?.('a[href]');if(!a||a.hasAttribute('download')||a.closest('.bmy-watch-overlay'))return;
  const u=urlOf(a.href);if(!u)return;
  if(child){
   if(isVideo(u)){event.preventDefault();event.stopImmediatePropagation();emit('video',u.href);}
   else if(u.href.split('#')[0]!==location.href.split('#')[0]&&['http:','https:'].includes(u.protocol)){event.preventDefault();event.stopImmediatePropagation();emit('navigate',u.href);}
  }else if(!['/watch','/shorts/'].some(x=>location.pathname.startsWith(x))&&location.hostname!=='music.youtube.com'&&isVideo(u)){
   event.preventDefault();event.stopImmediatePropagation();window.dispatchEvent(new Event('bmy-overlay-manual'));open(u);
  }
 },true);
 function update(s){enabled=!!s?.enabled&&!!s?.watchOverlay;if(!enabled&&!child)close();}
 browser.storage.local.get('settings').then(r=>update(BMYCore.normalize(r.settings)));
 browser.storage.onChanged.addListener((c,a)=>{if(a==='local'&&c.settings)update(BMYCore.normalize(c.settings.newValue));});
})();
