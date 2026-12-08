// Return YouTube Dislike supplies missing counts only. Requests contain the video ID.
globalThis.BMYVoteIcons = (() => {
  const cache = new Map();
  let activeId = null;
  let bar = null, resize = null;
  let retryAfter = 0;
  function count(control) {
    const button = control.querySelector('button');
    for (const text of [button?.getAttribute('aria-label'), button?.innerText]) {
      const match = String(text || '').match(/(?:^|\s)(\d+(?:[.,\u00a0\u202f]\d+)*)([KMB])?(?=\s|$)/i);
      if (!match) continue;
      const unit = match[2]?.toUpperCase();
      const raw = match[1];
      if (!unit && !/^\d+(?:[,\.\u00a0\u202f]\d{3})*$/.test(raw)) continue;
      const n = unit ? Number(raw.replace(',', '.')) * ({K:1e3,M:1e6,B:1e9}[unit]) : Number(raw.replace(/\D/g, ''));
      if (Number.isSafeInteger(Math.round(n))) return Math.round(n);
    }
    return null;
  }
  function clear() {
    resize?.disconnect();
    bar?.remove();
    bar = null;
  }
  async function lookup(id, entry, notify) {
    try {
      const data = await browser.runtime.sendMessage({type:'bmy-vote-counts', id});
      if (data?.retryAfter) retryAfter = data.retryAfter;
      if (data?.id !== id) { entry.expires = Date.now()+30000; return; }
      for (const key of ['likes','dislikes']) {
        if (Number.isSafeInteger(data[key]) && data[key] >= 0) entry[key] = data[key];
      }
    } catch { /* The player stays usable when estimates are unavailable. */ }
    finally { if (activeId === id) notify(); }
  }
  function sync(id, notify) {
    if (id !== activeId) { clear(); activeId = id; }
    if (!id || !/^[\w-]{11}$/.test(id) || document.hidden) return;
    const like = document.querySelector('yt-compactify-video-action-bar-view-model like-button-view-model, segmented-like-dislike-button-view-model like-button-view-model');
    const dislike = like?.parentElement.querySelector('dislike-button-view-model');
    if (!dislike) { clear(); return; }
    let likes = count(like), dislikes = count(dislike);
    const estimated = likes === null || dislikes === null;
    if (estimated) {
      let entry = cache.get(id);
      if ((!entry || Date.now() > entry.expires) && Date.now() >= retryAfter) {
        entry = {expires: Date.now()+300000};
        cache.set(id, entry);
        if (cache.size > 100) cache.delete(cache.keys().next().value);
        lookup(id, entry, notify);
      }
      likes ??= entry?.likes;
      dislikes ??= entry?.dislikes;
    }
    if (likes == null || dislikes == null || !(likes + dislikes)) { clear(); return; }
    const group = like.parentElement;
    if (!bar || bar.parentElement !== like) {
      clear();
      bar = document.createElement('span');
      bar.className = 'bmy-rating-bar';
      bar.setAttribute('role','img');
      like.append(bar);
      resize = new ResizeObserver(notify);
      for (const el of [group,like,dislike]) resize.observe(el);
    }
    const left = like.getBoundingClientRect(), right = dislike.getBoundingClientRect();
    const start = Math.min(left.left,right.left), end = Math.max(left.right,right.right);
    const inset = 7;
    bar.style.left = (start - left.left + inset) + 'px';
    bar.style.width = Math.max(0, end - start - 2 * inset) + 'px';
    bar.style.bottom = (left.bottom - Math.max(left.bottom,right.bottom)) + 'px';
    const share = 100 * likes / (likes + dislikes);
    const tenths = Math.round(share * 10);
    bar.style.setProperty('--bmy-like-share', share+'%');
    const labels = [tenths/10+'%', (1000-tenths)/10+'%'];
    bar.setAttribute('aria-label', (estimated ? 'Estimated: ' : '')+labels[0]+' likes, '+labels[1]+' dislikes');

  }
  return {sync};
})();
