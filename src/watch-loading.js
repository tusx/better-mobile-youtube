(() => {
  'use strict';
  let enabled = false;
  let frame = 0;
  let recheckTimer = 0;
  function clearLoadingIndicator() {
    clearTimeout(recheckTimer);
    recheckTimer = 0;
    // An extension reload may leave markup from the previous content script.
    document.querySelectorAll('#bmy-video-loading').forEach(node => node.remove());
  }
  function syncLoadingIndicator() {
    if (!enabled || location.pathname !== '/watch' || !new URLSearchParams(location.search).has('v') || document.hidden) {
      clearLoadingIndicator();
      return;
    }
    const media = document.querySelector('#movie_player video, .html5-video-player video, video.html5-main-video');
    const host = media?.closest('#movie_player, .html5-video-player') ||
      document.querySelector('#movie_player, .html5-video-player, #player');
    // HAVE_CURRENT_DATA means a frame is available, including a paused first frame.
    if (media?.readyState >= 2 || media?.ended || media?.error ||
        host?.matches('.ytp-error') || document.querySelector('yt-playability-error-supported-renderers, ytm-player-error-message-renderer')) {
      clearLoadingIndicator();
      return;
    }
    let loadingIndicator = document.getElementById('bmy-video-loading');
    if (!loadingIndicator) {
      loadingIndicator = document.createElement('div');
      loadingIndicator.id = 'bmy-video-loading';
      loadingIndicator.setAttribute('role', 'status');
      loadingIndicator.textContent = 'Loading video…';
    }
    const parent = host?.getBoundingClientRect().height > 0 ? host : document.body;
    if (parent && loadingIndicator.parentElement !== parent) parent.append(loadingIndicator);
    // Readiness can advance without another DOM mutation or observed media event.
    if (!recheckTimer) recheckTimer = setTimeout(() => {
      recheckTimer = 0;
      syncLoadingIndicator();
    }, 350);
  }
  for (const name of ['loadeddata', 'playing', 'emptied', 'error', 'pause', 'canplay']) {
    document.addEventListener(name, event => {
      if (event.target instanceof HTMLVideoElement) syncLoadingIndicator();
    }, true);
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0;
      syncLoadingIndicator();
    });
  }
  const observer = new MutationObserver(schedule);
  function observe() {
    observer.observe(document, {childList: true, subtree: true});
    schedule();
  }
  document.addEventListener('visibilitychange', schedule);
  document.addEventListener('yt-navigate-finish', schedule);
  document.addEventListener('loadstart', schedule, true);
  window.addEventListener('popstate', schedule);
  window.addEventListener('pagehide', () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    frame = 0;
    clearLoadingIndicator();
  });
  window.addEventListener('pageshow', observe);
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.settings) {
      enabled = changes.settings.newValue?.enabled !== false;
      schedule();
    }
  });
  browser.storage.local.get('settings').then(({settings}) => {
    enabled = settings?.enabled !== false;
    observe();
  });
})();
