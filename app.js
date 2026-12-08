(() => {
  'use strict';
  if (!BMYCore.supportedHost(location.hostname) || window.top !== window) return;
  const api = browser;
  let settings=BMYCore.normalize(), video=null, qualityKey='', lastURL=location.href;
  let shortsAdvanced=false,playbackToken=null,playbackAnnounced=false,settingsReady=false;
  let captionIntentUntil=0, recoveryWanted=false, autoPausing=false, recoveryUI=null;
  let scheduled=0, rateTimer=0, disposed=false;
  const positions=new Map();
  function player() {
    for(const selector of ['#movie_player','.html5-video-player','#player','ytmusic-player'])for(const el of document.querySelectorAll(selector)){
      const p=el.wrappedJSObject||el;
      if(['getAvailableQualityLevels','getOption','getPlaybackQuality'].some(k=>typeof p[k]==='function'))return p;
    }
    return null;
  }
  function isShorts(){return location.pathname.startsWith('/shorts/');}
  function activeVideo(){
    const carousel = isShorts() && document.querySelector('shorts-carousel');
    if (carousel) {
      return carousel.querySelector('.ytShortsCarouselPlayerSlot shorts-video video.html5-main-video') ||
        carousel.querySelector('.carousel-item[aria-hidden="false"] shorts-video video.html5-main-video');
    }
    return document.querySelector('ytd-reel-video-renderer[is-active] video, ytm-reel-item-renderer[is-active] video') ||
      document.querySelector('video.html5-main-video') || document.querySelector('video');
  }
  function isAd() {return Boolean(document.querySelector('.ad-showing, .ad-interrupting'));}
  let saving=Promise.resolve();
  function save(patch) {
    saving=saving.catch(()=>{}).then(async()=>{const stored=await api.storage.local.get('settings');settings=BMYCore.normalize({...stored.settings,...patch});await api.storage.local.set({settings});});
    return saving;
  }
  function persist(patch,message){return save(patch).then(()=>{if(message)toast(message);}).catch(()=>toast('Could not save preference. Please try again.'));}
  function captionButton() {return document.querySelector('.ytp-subtitles-button[aria-pressed], button[aria-label][data-bmy-caption]');}
  function captionTracks(){try{const p=player();const tracks=p&&typeof p.getOption==='function'?p.getOption('captions','tracklist'):[];return Array.isArray(tracks)?Array.from(tracks).filter(t=>t&&typeof t.languageCode==='string'):[];}catch{return [];}}
  function selectedCaption(){try{const p=player();return p&&typeof p.getOption==='function'?p.getOption('captions','track'):null;}catch{return null;}}
  function applyCaptions() {
    if(performance.now()<captionIntentUntil || !settings.enabled || !settings.rememberCaptions || settings.captions===null || isAd())return;
    const p=player(),currentTrack=selectedCaption();
    if(settings.captions && settings.captionLanguage && captionTracks().some(t=>t.languageCode===settings.captionLanguage) && currentTrack?.languageCode!==settings.captionLanguage && typeof p?.setOption==='function'){
      const track={languageCode:settings.captionLanguage};
      try{p.setOption('captions','track',typeof cloneInto==='function'?cloneInto(track,window):track);}catch{}
    }
    const button=captionButton(); if(!button || button.disabled || button.getAttribute('aria-disabled')==='true')return;
    const current=button.getAttribute('aria-pressed');
    if((current==='true'||current==='false') && (current==='true')!==settings.captions)button.click();
  }
  function applySpeed() {
    if(!settingsReady || !video || rateTimer || !settings.enabled || isAd())return;
    const enabled=isShorts()?settings.shortsSpeedEnabled:settings.rememberSpeed, rate=isShorts()?settings.shortsSpeed:settings.speed;
    if(!enabled||video.playbackRate===rate)return;
    video.playbackRate=rate;
  }
  function applyQuality() {
    if(!settings.enabled || isAd())return;
    const p=player(); if(!p)return;
    const cap=settings.quality;
    try {
      if(typeof p.getAvailableQualityLevels!=='function')return;
      const levels=Array.from(p.getAvailableQualityLevels());
      const target=BMYCore.quality(levels,cap);
      const key=`${location.href}|${cap}|${levels.join(',')}`;
      if(qualityKey===key || !target)return;
      // Undocumented YouTube capability, checked each time; never synthesize/extract streams.
      if(typeof p.setPlaybackQualityRange==='function')p.setPlaybackQualityRange(target,target);
      else if(typeof p.setPlaybackQuality==='function')p.setPlaybackQuality(target);
      else return;
      qualityKey=key;
    } catch { /* API absent/changed: native Auto remains available. */ }
  }
  function cancelRateSave() {
    clearTimeout(rateTimer);
    rateTimer = 0;
  }
  function rateChanged() {
    cancelRateSave();
    if (!settingsReady || location.href !== lastURL || !video || !settings.enabled || isAd()) return;
    const shorts = isShorts();
    const key = shorts ? 'shortsSpeed' : 'speed';
    const enabled = shorts ? settings.shortsSpeedEnabled : settings.rememberSpeed;
    const rate = video.playbackRate;
    if (!enabled || rate === settings[key] || rate < 0.25 || rate > (shorts ? 2 : 4)) return;
    const media = video, url = location.href;
    rateTimer = setTimeout(() => {
      rateTimer = 0;
      if (disposed || location.href !== url || activeVideo() !== media || isAd() ||
          !settings.enabled || !(shorts ? settings.shortsSpeedEnabled : settings.rememberSpeed) ||
          media.playbackRate !== rate || settings[key] === rate) return;
      settings[key] = rate;
      persist({[key]: rate});
    }, 100);
  }
  function ready() {applySpeed();applyCaptions();applyQuality();syncShorts();announcePlayback();}
  function toast(text) {
    let box=document.getElementById('bmy-notice');if(!box){box=document.createElement('div');box.id='bmy-notice';box.setAttribute('role','status');document.body.append(box);}
    box.textContent=text;clearTimeout(box._timer);box._timer=setTimeout(()=>box.remove(),2500);
  }
  function clearRecovery(){if(recoveryUI)recoveryUI.remove();recoveryUI=null;}
  function showRecovery(text){
    if(!recoveryUI){recoveryUI=document.createElement('div');recoveryUI.className='bmy-recovery';recoveryUI.setAttribute('role','status');const label=document.createElement('span');recoveryUI.append(label);const cancel=document.createElement('button');cancel.textContent='Cancel';cancel.addEventListener('click',()=>{recoveryWanted=false;clearRecovery();video?.pause();});recoveryUI.append(cancel);document.body.append(recoveryUI);}
    recoveryUI.firstChild.textContent=text;
  }
  let watchId = null, autoplayDone = false, autoplayAttempts = 0, autoplayTimer = 0;
  function currentWatchId() {
    return location.pathname === '/watch' && location.hostname !== 'music.youtube.com'
      ? new URL(location.href).searchParams.get('v') : null;
  }
  function finishAutoplay() {
    autoplayDone = true;
    clearTimeout(autoplayTimer);
    autoplayTimer = 0;
  }
  function startButton() {
    const selector = '.ytp-large-play-button, button[aria-label="Play" i], button[aria-label="Play video" i], button.ytp-play-button[data-title-no-tooltip="Play" i]';
    const root = document.querySelector('#movie_player, .html5-video-player, #player');
    return Array.from(root?.querySelectorAll(selector) || []).find(button =>
      !button.disabled && button.getAttribute('aria-disabled') !== 'true' &&
      button.getClientRects().length && getComputedStyle(button).visibility === 'visible');
  }
  function syncAutoplay() {
    const id = currentWatchId();
    if (id !== watchId) {
      clearTimeout(autoplayTimer);
      autoplayTimer = 0;
      watchId = id;
      autoplayDone = false;
      autoplayAttempts = 0;
    }
    if (!id || autoplayDone || autoplayTimer || !settingsReady || !settings.enabled ||
        !settings.autoplayVideos || disposed || document.hidden) return;
    const media = video;
    if (media !== activeVideo()) return;
    if (media && (!media.paused || media.ended)) {
      if (media.ended || media.readyState >= 3) finishAutoplay();
      return;
    }
    const button = startButton();
    if ((!media && !button) || autoplayAttempts >= 8) return;
    // An empty player can appear well before YouTube attaches its stream.
    if (!button && !media.readyState && !media.srcObject && !media.currentSrc &&
        !media.getAttribute('src') && !media.querySelector('source[src]')) return;
    autoplayAttempts++;
    autoplayTimer = setTimeout(() => {
      autoplayTimer = 0;
      syncAutoplay();
    }, 800);
    if (button && (!media || !media.readyState || autoplayAttempts % 2 === 0)) {
      button.click();
      return;
    }
    media.play().catch(error => {
      if (watchId !== id || currentWatchId() !== id || video !== media || autoplayDone) return;
      if (error.name === 'NotAllowedError') {
        if (autoplayAttempts === 1 && startButton()) return;
        finishAutoplay();
        if (!disposed && !document.hidden && settings.enabled && settings.autoplayVideos)
          toast('Firefox blocked autoplay. Tap Play or allow autoplay for YouTube.');
      }
    });
  }
  document.addEventListener('visibilitychange', schedule);
  document.addEventListener('loadstart', schedule, true);
  document.addEventListener('loadedmetadata', schedule, true);
  document.addEventListener('canplay', schedule, true);
  function disconnected(){
    if(!settings.enabled||!settings.networkRecovery||!video||video.paused||video.ended)return;
    recoveryWanted=true;autoPausing=true;video.pause();showRecovery('Waiting for network');
  }
  function paused(){playbackAnnounced=false;if(autoPausing){autoPausing=false;return;}recoveryWanted=false;clearRecovery();}
  function announcePlayback(){if(settingsReady&&!playbackAnnounced&&video&&!video.paused&&!video.ended&&video.readyState>=3&&settings.enabled&&settings.singlePlayback&&location.hostname!=='music.youtube.com'){playbackAnnounced=true;playbackToken=crypto.randomUUID();api.runtime?.sendMessage?.({type:'bmy-playing',token:playbackToken})?.catch(()=>{playbackAnnounced=false;});}}
  function playing(){if(currentWatchId() === watchId && !isAd()) finishAutoplay();announcePlayback();shortsAdvanced=false;recoveryWanted=false;autoPausing=false;clearRecovery();ready();}
  async function reconnected(){
    if(disposed||!recoveryWanted||!settings.enabled||!settings.networkRecovery||!video)return;
    showRecovery('Connection available; resuming playback');
    try{await video.play();recoveryWanted=false;clearRecovery();}
    catch{recoveryWanted=false;showRecovery('Tap the YouTube Play button to resume');}
  }
  window.addEventListener('offline',disconnected);window.addEventListener('online',reconnected);
  const feedLinks=new Map();
  function feedLinkEnabled(link){
    if(!settings.enabled || isShorts() || location.hostname==='music.youtube.com')return false;
    if(location.pathname!=='/watch')return settings.feedNewTab;
    return settings.recommendationNewTab && Boolean(link?.closest('#related, ytm-item-section-renderer, ytm-compact-video-renderer, ytd-compact-video-renderer'));
  }
  function feedVideoLink(link){
    if(!link||link.hasAttribute('download'))return false;
    try{const url=new URL(link.href,location.href);return ['https:','http:'].includes(url.protocol)&&['youtube.com','www.youtube.com','m.youtube.com'].includes(url.hostname)&&url.pathname==='/watch'&&Boolean(url.searchParams.get('v'));}catch{return false;}
  }
  function restoreFeedLink(link,old){
    if(link.getAttribute('target')==='_blank'){if(old.target===null)link.removeAttribute('target');else link.setAttribute('target',old.target);}
    if(link.getAttribute('rel')===old.appliedRel){if(old.rel===null)link.removeAttribute('rel');else link.setAttribute('rel',old.rel);}
    feedLinks.delete(link);
  }
  function prepareFeedLink(link){
    if(!feedLinkEnabled(link)||!feedVideoLink(link))return false;
    if(feedLinks.has(link))return true;
    if(link.hasAttribute('target'))return false; // Respect explicitly chosen native destinations.
    const old={target:link.getAttribute('target'),rel:link.getAttribute('rel')};
    const tokens=new Set((old.rel||'').split(/\s+/).filter(Boolean));tokens.add('noopener');old.appliedRel=Array.from(tokens).join(' ');
    feedLinks.set(link,old);link.setAttribute('target','_blank');link.setAttribute('rel',old.appliedRel);return true;
  }
  function syncFeedLinks(){
    for(const [link,old] of feedLinks)if(!link.isConnected||!feedLinkEnabled(link)||!feedVideoLink(link))restoreFeedLink(link,old);
    if(settings.enabled)for(const link of document.querySelectorAll('a[href]'))prepareFeedLink(link);
  }
  function filterFeed(){
    const targets=new Set();
    if(settings.enabled&&location.hostname!=='music.youtube.com'){
      if (location.pathname === '/') {
        const shelves = 'ytm-rich-section-renderer, ytd-rich-section-renderer, grid-shelf-view-model, ytm-reel-shelf-renderer, ytm-shelf-renderer, ytd-rich-shelf-renderer';
        const cards = 'ytm-rich-item-renderer, ytd-rich-item-renderer, ytm-video-with-context-renderer, ytm-compact-video-renderer';
        for (const header of document.querySelectorAll('yt-section-header-view-model, .shelf-title-table, ytd-rich-shelf-renderer #title')) {
          const title = header.querySelector('h2, h3, [role="heading"]') || header;
          if (/^(?:youtube +)?playables(?:$|\s*(?:[·:|]|play all|view all|see all))/i.test(title.textContent.trim())) {
            const shelf = header.closest(shelves);
            if (shelf) targets.add(shelf);
          }
        }
        for (const item of document.querySelectorAll('ytm-mini-game-card-view-model, mini-game-card-view-model, a[href*="/playables"], a[href*="/playable/"]')) {
          if (item.matches('a') && (item.origin !== location.origin || !/^\/playables?(?:\/|$)/.test(item.pathname))) continue;
          const shelf = item.closest(shelves);
          const target = shelf && !shelf.querySelector('a[href*="/watch?"], a[href*="/shorts/"]')
            ? shelf : item.closest(cards) || item;
          targets.add(target);
        }
      }
      if (settings.hideCommunityPosts && !location.pathname.startsWith('/post/')) {
        const posts = document.querySelectorAll('ytm-backstage-post-thread-renderer, ytd-backstage-post-thread-renderer, ytm-backstage-post-renderer, ytd-backstage-post-renderer');
        for (const post of posts) {
          const thread = post.closest('ytm-backstage-post-thread-renderer, ytd-backstage-post-thread-renderer') || post;
          const content = thread.parentElement;
          const section = content?.parentElement;
          const standalone = content?.matches('.rich-section-content, #content') &&
            content.children.length === 1 && section?.matches('ytm-rich-section-renderer, ytd-rich-section-renderer, ytm-rich-item-renderer, ytd-rich-item-renderer');
          targets.add(standalone ? section : thread);
        }
      }
      if(settings.hideMembers){
        for(const badge of document.querySelectorAll('.badge-style-type-members-only, yt-badge-shape[aria-label="Members only"], yt-badge-shape[aria-label="Members-only"]')){
          const card=badge.closest('ytd-rich-item-renderer,ytd-video-renderer,ytd-grid-video-renderer,ytm-video-with-context-renderer,ytm-compact-video-renderer');if(card)targets.add(card);
        }
      }
    }
    for(const el of document.querySelectorAll('.bmy-filtered'))if(!targets.has(el))el.classList.remove('bmy-filtered');
    for(const el of targets)el.classList.add('bmy-filtered');
  }
  let shortsVideo=null,originalLoop=false;
  function shortsNextButton(){return document.querySelector('ytd-shorts #navigation-button-down button, ytd-shorts button#navigation-button-down, shorts-page button.ytShortsCarouselShortsA11yNavButton[aria-label="Next video"]');}
  function shortsCommentsOpen(){
    const panels=document.querySelectorAll('ytm-engagement-panel.is-shorts-style, ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-comments-section"][visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"], ytm-engagement-panel-section-list-renderer:has(ytm-comments-section-renderer), [role="dialog"]:has(ytd-comments), [role="dialog"]:has(ytm-comments-section-renderer)');
    return Array.from(panels).some(el=>el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden');
  }
  function advanceShort(){
    if(!settings.enabled||!settings.shortsAutoScroll||!isShorts()||isAd()||shortsVideo!==video||!video?.ended||shortsAdvanced||shortsCommentsOpen())return;
    const next=shortsNextButton();if(next&&!next.disabled&&next.getAttribute('aria-disabled')!=='true'){shortsAdvanced=true;next.click();}
  }
  // YouTube can re-enable looping after the shared player has started.
  const shortsLoopObserver = new MutationObserver(() => {
    if (shortsVideo?.loop) shortsVideo.loop = false;
  });
  function syncShorts(){
    const next=settings.enabled&&settings.shortsAutoScroll&&isShorts()&&shortsNextButton()?video:null;
    if(shortsVideo===next){if(next&&next.loop)next.loop=false;return;}
    shortsLoopObserver.disconnect();
    if(shortsVideo){shortsVideo.removeEventListener('ended',advanceShort);shortsVideo.loop=originalLoop;}
    shortsVideo=next;shortsAdvanced=false;
    if(next){
      originalLoop=next.loop;
      next.loop=false;
      shortsLoopObserver.observe(next,{attributes:true,attributeFilter:['loop']});
      next.addEventListener('ended',advanceShort);
    }
  }
  function syncCompactShorts() {
    const home = settingsReady && settings.enabled &&
      location.hostname === 'm.youtube.com' && location.pathname === '/';
    document.documentElement.classList.toggle('bmy-compact-home-shorts', home && settings.compactShorts);
  }
  function reconcile() {
    scheduled=0;if(disposed)return;
    syncCompactShorts();
    globalThis.BMYVoteIcons?.sync(settingsReady && settings.enabled && settings.voteIcons ? currentWatchId() : null, schedule);
    const next=activeVideo();
    if(next!==video){
      cancelRateSave();
      if(video){video.removeEventListener('pause',paused);video.removeEventListener('playing',playing);video.removeEventListener('ratechange',rateChanged);video.removeEventListener('loadedmetadata',ready);video.removeEventListener('play',ready);}
      clearRecovery();recoveryWanted=false;video=next;playbackAnnounced=false;playbackToken=null;qualityKey='';
      if(video){video.addEventListener('pause',paused);video.addEventListener('playing',playing);video.addEventListener('ratechange',rateChanged);video.addEventListener('loadedmetadata',ready);video.addEventListener('play',ready);}
      ready();
    }
    if(location.href!==lastURL){recoveryWanted=false;clearRecovery();cancelRateSave();qualityKey='';lastURL=location.href;ready();}
    if(!settings.enabled||!settings.networkRecovery){recoveryWanted=false;clearRecovery();}
    syncAutoplay();
    applyCaptions();applyQuality();filterFeed();syncShorts();syncFeedLinks();
  }
  function schedule(){if(!scheduled&&!disposed)scheduled=setTimeout(reconcile,150);}
  const observer=new MutationObserver(schedule);
  observer.observe(document.documentElement,{childList:true,subtree:true});
  document.addEventListener('click',event=>{
    if(!event.isTrusted || !settings.enabled)return;
    const feedLink=event.target.closest?.('a[href]');
    if(event.button===0&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey&&prepareFeedLink(feedLink)){
      // Keep browser's genuine anchor default/new-tab action, but prevent YouTube's same-tab SPA handler.
      event.stopImmediatePropagation();return;
    }

    const button=event.target.closest?.('.ytp-subtitles-button[aria-pressed], button[data-bmy-caption]');
    if(button && settings.rememberCaptions){captionIntentUntil=performance.now()+500;setTimeout(()=>{
      const state=button.getAttribute('aria-pressed');if(state==='true'||state==='false')persist({captions:state==='true'});
    },0);}
    const item=event.target.closest?.('.ytp-menuitem, [role="menuitemradio"]');
    if(item){
      const label=(item.querySelector('.ytp-menuitem-label')||item).textContent.trim();
      const match=label.match(/^(144|240|360|480|720|1080|1440|2160)p(?:\s|$|60)/);
      const qualityMenu=item.parentElement && /(?:144|240|360|480|720|1080|1440|2160)p/.test(item.parentElement.textContent);
      if(match || (label==='Auto'&&qualityMenu)){
        const target=match?match[1]:'auto';qualityKey='';persist({quality:target},target==='auto'?'Saved quality: Auto':`Saved maximum quality: ${target}p`);
      }
    }
    if(settings.restoreScroll && event.target.closest?.('a[href]'))positions.set(location.href,{x:scrollX,y:scrollY});
  },true);
  document.addEventListener('keydown',event=>{
    if(!event.isTrusted||event.target.closest?.('input,textarea,select,[contenteditable=true]'))return;
    if(event.key.toLowerCase()==='c'&&settings.enabled&&settings.rememberCaptions){captionIntentUntil=performance.now()+500;setTimeout(()=>{const state=captionButton()?.getAttribute('aria-pressed');if(state==='true'||state==='false')persist({captions:state==='true'});},0);}
  },true);
  window.addEventListener('popstate',()=>{
    schedule();const point=positions.get(location.href);
    if(settings.enabled&&settings.restoreScroll&&point)requestAnimationFrame(()=>scrollTo(point.x,point.y));
  });
  for(const name of ['yt-navigate-finish','yt-page-data-updated'])document.addEventListener(name,schedule);

  api.runtime?.onMessage?.addListener(message=>{
    if(message?.type==='bmy-pause-prior'&&message.token===playbackToken&&settings.enabled&&settings.singlePlayback&&location.hostname!=='music.youtube.com'){
      recoveryWanted=false;clearRecovery();video?.pause();
    }
  });
  api.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local'||!changes.settings)return;
    settings=BMYCore.normalize(changes.settings.newValue);if(!settings.enabled||!settings.singlePlayback)playbackAnnounced=false;qualityKey='';ready();schedule();
  });
  window.addEventListener('pagehide',()=>{cancelRateSave();clearTimeout(autoplayTimer);autoplayTimer=0;disposed=true;shortsLoopObserver.disconnect();if(shortsVideo){shortsVideo.removeEventListener('ended',advanceShort);shortsVideo.loop=originalLoop;shortsVideo=null;}observer.disconnect();clearTimeout(scheduled);scheduled=0;recoveryWanted=false;clearRecovery();});
  window.addEventListener('pageshow',event=>{if(event.persisted){disposed=false;observer.observe(document.documentElement,{childList:true,subtree:true});schedule();}});
  api.storage.local.get(['settings','bmy_playback_speed']).then(result=>{
    settings=BMYCore.normalize(result.settings || {speed:Number(result.bmy_playback_speed)||1});settingsReady=true;reconcile();ready();
  }).catch(()=>{settingsReady=true;reconcile();ready();});
})();
