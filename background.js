/* Event-page-safe coordination of normal YouTube playback; Music stays separate. */
(() => {
  'use strict';
  const store=browser.storage.session||browser.storage.local;
  let queue=Promise.resolve();
  function eligible(sender,message){
    try{return sender.tab&&(sender.frameId===0||message.overlay===true)&&['youtube.com','www.youtube.com','m.youtube.com'].includes(new URL(sender.url).hostname);}catch{return false;}
  }
  let ratingsBlockedUntil = 0;
  async function getRatings(id) {
    if (Date.now() < ratingsBlockedUntil) return {retryAfter:ratingsBlockedUntil};
    const response = await fetch('https://returnyoutubedislikeapi.com/votes?videoId='+id, {
      credentials:'omit', referrerPolicy:'no-referrer', redirect:'error', signal:AbortSignal.timeout(15000)
    });
    if (response.status === 429) {
      ratingsBlockedUntil = Date.now()+Math.max(60,Number(response.headers.get('Retry-After')) || 60)*1000;
      return {retryAfter:ratingsBlockedUntil};
    }
    if (!response.ok) return null;
    const data = await response.json();
    return data.id === id ? {id, likes:data.likes, dislikes:data.dislikes} : null;
  }
  browser.runtime.onMessage.addListener((message,sender)=>{
    if (message?.type === 'bmy-vote-counts' && sender.frameId === 0 &&
        eligible(sender,message) && typeof message.id === 'string' && /^[\w-]{11}$/.test(message.id)) {
      const url = new URL(sender.tab.url || sender.url);
      if (url.pathname !== '/watch' || url.searchParams.get('v') !== message.id) return;
      return browser.storage.local.get('settings').then(({settings}) =>
        settings?.voteIcons && settings.enabled !== false ? getRatings(message.id) : null
      ).catch(() => null);
    }
    if(message?.type!=='bmy-playing'||typeof message.token!=='string'||!eligible(sender,message))return;
    queue=queue.catch(()=>{}).then(async()=>{
      const previous=(await store.get('bmyActivePlayback')).bmyActivePlayback;
      const active={tabId:sender.tab.id,token:message.token,frameId:sender.frameId};
      await store.set({bmyActivePlayback:active});
      if(previous&&previous.tabId!==active.tabId){
        // Token prevents a delayed command from pausing a newer playback session.
        await browser.tabs.sendMessage(previous.tabId,{type:'bmy-pause-prior',token:previous.token},{frameId:previous.frameId||0}).catch(()=>{});
      }
    });
    return queue;
  });
})();
