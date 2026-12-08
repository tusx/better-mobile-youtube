(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BMYCore = api;
})(globalThis, function () {
  'use strict';
  const defaults = Object.freeze({ enabled: true, autoplayVideos: true, rememberSpeed: true, speed: 1, rememberCaptions: true, captions: null, captionLanguage: null, quality: 'auto', networkRecovery: true, restoreScroll: true, hideCommunityPosts:false, hideMembers:false, voteIcons:false, compactShorts:true, shortsAutoScroll:true, shortsSpeedEnabled:false, shortsSpeed:1, feedNewTab:true, recommendationNewTab:false, singlePlayback:true });
  const caps = ['auto', '144', '240', '360', '480', '720', '1080', '1440', '2160'];
  function normalize(value) {
    const out = {...defaults};
    if (!value || typeof value !== 'object') return out;
    for (const k of ['enabled','autoplayVideos','rememberSpeed','rememberCaptions','restoreScroll','networkRecovery','hideCommunityPosts','hideMembers','voteIcons','compactShorts','shortsAutoScroll','shortsSpeedEnabled','feedNewTab','recommendationNewTab','singlePlayback']) if (typeof value[k] === 'boolean') out[k] = value[k];
    if (Number.isFinite(Number(value.speed)) && Number(value.speed) >= .25 && Number(value.speed) <= 4) out.speed = Number(value.speed);
    if(Number.isFinite(Number(value.shortsSpeed)) && Number(value.shortsSpeed)>=.25 && Number(value.shortsSpeed)<=2)out.shortsSpeed=Number(value.shortsSpeed);
    if (typeof value.captions === 'boolean') out.captions = value.captions;
    if(typeof value.captionLanguage==='string' && /^[a-zA-Z0-9-]{2,35}$/.test(value.captionLanguage))out.captionLanguage=value.captionLanguage;
    if (caps.includes(String(value.quality))) out.quality = String(value.quality);
    return out;
  }
  const heights = {tiny:144, small:240, medium:360, large:480, hd720:720, hd1080:1080, hd1440:1440, hd2160:2160, highres:4320};
  function quality(levels, cap) {
    if (cap === 'auto') return 'auto';
    if (!Array.isArray(levels)) return null;
    return levels.filter(x => heights[x] && heights[x] <= Number(cap)).sort((a,b)=>heights[b]-heights[a])[0] || null;
  }
  function supportedHost(host) { return ['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com'].includes(host); }
  return {defaults, caps, normalize, quality, supportedHost};
});
