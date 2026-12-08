const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_EXECUTABLE});
  try {
    const page = await browser.newPage();
    await page.route('https://m.youtube.com/**', route => route.fulfill({
      contentType: 'text/html', body: '<div id="movie_player"><video class="html5-main-video"></video></div>'
    }));
    await page.addInitScript(() => {
      const listeners = [];
      window.browser = {storage: {
        local: {
          get: async () => ({settings: JSON.parse(localStorage.getItem('settings') || '{}')}),
          set: async ({settings}) => {
            localStorage.setItem('settings', JSON.stringify(settings));
            listeners.forEach(fn => fn({settings: {newValue: settings}}, 'local'));
          }
        },
        onChanged: {addListener: fn => listeners.push(fn)}
      }};
    });
    await page.goto('https://m.youtube.com/watch?v=first');
    await page.evaluate(() => {
      window.attempts = 0;
      const video = document.querySelector('video');
      Object.defineProperty(video, 'readyState', {value: 4, configurable: true});
      Object.defineProperty(video, 'paused', {value: true, writable: true});
      video.play = async () => {
        if (++window.attempts === 1) throw new DOMException('Loading', 'AbortError');
        video.paused = false;
        video.dispatchEvent(new Event('playing'));
      };
    });
    for (const path of ['src/core.js', 'app.js']) await page.addScriptTag({path});
    await page.waitForFunction(() => attempts === 2);
    await page.evaluate(() => {
      const video = document.querySelector('video');
      video.paused = true;
      video.dispatchEvent(new Event('pause'));
      document.dispatchEvent(new Event('yt-page-data-updated'));
    });
    await page.waitForTimeout(1100);
    assert.equal(await page.evaluate(() => attempts), 2);
    await page.evaluate(() => {
      history.pushState({}, '', '/watch?v=second');
      document.dispatchEvent(new Event('yt-navigate-finish'));
    });
    await page.waitForFunction(() => attempts === 3);
    await page.evaluate(() => {
      const video = document.querySelector('video');
      video.paused = true;
      video.play = async () => { attempts++; throw new DOMException('Loading', 'AbortError'); };
      history.pushState({}, '', '/watch?v=third');
      document.dispatchEvent(new Event('yt-navigate-finish'));
    });
    await page.waitForFunction(() => attempts === 4);
    await page.evaluate(() => browser.storage.local.set({settings: {autoplayVideos: false}}));
    await page.waitForTimeout(1100);
    assert.equal(await page.evaluate(() => attempts), 4);
    await page.evaluate(() => {
      history.pushState({}, '', '/watch?v=cold');
      const video = document.querySelector('video');
      Object.defineProperty(video, 'readyState', {value: 0});
      const button = document.createElement('button');
      button.setAttribute('aria-label', 'Play video');
      button.textContent = 'Play';
      window.startClicks = 0;
      button.onclick = () => {
        startClicks++;
        if (startClicks === 2) {
          video.paused = false;
          video.dispatchEvent(new Event('playing'));
        }
      };
      document.querySelector('#movie_player').append(button);
      return browser.storage.local.set({settings: {autoplayVideos: true}});
    });
    await page.waitForFunction(() => startClicks === 2 && !document.querySelector('video').paused);
    await page.waitForTimeout(1000);
    assert.equal(await page.evaluate(() => startClicks), 2);
    await page.evaluate(() => browser.storage.local.set({settings: {autoplayVideos: false}}));
    await page.route('**/test-popup', route => route.fulfill({path: 'popup.html', contentType: 'text/html'}));
    for (const file of ['src/core.js', 'popup.js', 'popup.css']) {
      await page.route('**/' + file, route => route.fulfill({path: file}));
    }
    await page.goto('https://m.youtube.com/test-popup');
    const toggle = page.locator('#autoplayVideos');
    assert.equal(await toggle.isChecked(), false);
    await page.evaluate(() => browser.storage.local.set({settings: {autoplayVideos: false, speed: 1.7}}));
    await page.waitForFunction(() => document.querySelector('#speed').value === '1.7');
    await toggle.check();
    await page.waitForFunction(() => JSON.parse(localStorage.settings).autoplayVideos === true);
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#autoplayVideos').checked);
    await toggle.uncheck();
    await page.waitForFunction(() => JSON.parse(localStorage.settings).autoplayVideos === false);
    await page.reload();
    assert.equal(await toggle.isChecked(), false);
    const compact = page.getByRole('checkbox', {name: 'Compact Shorts'});
    await compact.uncheck();
    await page.waitForFunction(() => JSON.parse(localStorage.settings).compactShorts === false);
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#quality').options.length > 0);
    assert.equal(await compact.isChecked(), false);
    await compact.check();
    await page.waitForFunction(() => JSON.parse(localStorage.settings).compactShorts === true);
    await page.goto('https://m.youtube.com/watch?v=loading');
    await page.evaluate(() => document.querySelector('video').remove());
    await page.addStyleTag({path: 'src/watch-loading.css'});
    await page.addScriptTag({path: 'src/watch-loading.js'});
    const indicator = page.locator('#bmy-video-loading');
    await page.waitForFunction(() => {
      const box = document.querySelector('#bmy-video-loading');
      return box && getComputedStyle(box).opacity === '1';
    });
    assert.equal(await indicator.innerText(), 'Loading video…');
    assert.equal(await indicator.evaluate(el => getComputedStyle(el).pointerEvents), 'none');
    await page.evaluate(() => {
      const media = document.createElement('video');
      media.className = 'html5-main-video';
      document.querySelector('#movie_player').append(media);
    });
    await page.waitForTimeout(500);
    assert.equal(await indicator.isVisible(), true);
    await page.evaluate(() => {
      const media = document.querySelector('video');
      Object.defineProperty(media, 'readyState', {value: 2, configurable: true});
      // A paused first frame becomes available without a delivered media event.
    });
    await indicator.waitFor({state: 'detached'});
    await page.evaluate(() => {
      const stale = document.createElement('div');
      stale.id = 'bmy-video-loading';
      document.body.append(stale);
    });
    await indicator.waitFor({state: 'detached'});

    await page.evaluate(() => {
      history.pushState({}, '', '/shorts/sample');
      document.querySelector('video').remove();
      document.dispatchEvent(new Event('yt-navigate-finish'));
    });
    await page.waitForTimeout(500);
    assert.equal(await indicator.count(), 0);
    console.log('PASS watch loading: delayed player creation, empty media, first frame and Shorts navigation.');
    console.log('PASS watch autoplay: retries, manual pause, navigation, disabled retry and persistent popup toggle.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
