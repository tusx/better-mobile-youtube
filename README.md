# Better Mobile YouTube

Better Mobile YouTube adds playback preferences, feed filters, and Shorts controls to Firefox. The GitHub build uses a separate extension ID from the older Mozilla Add-ons listing. Disable the older extension before testing this build to avoid running both on the same page.

## Install in Firefox Nightly for Android

1. On your phone, open the [0.1.4 release](https://github.com/tusx/better-mobile-youtube/releases/tag/v0.1.4) and download **better-mobile-youtube-0.1.4-nightly.xpi** from **Assets**. Save it to Downloads.
2. This GitHub build is unsigned. In a Nightly profile used for testing, open `about:config`, search for `xpinstall.signatures.required`, and set it to **false**. This relaxes signature checks for every extension in that profile. If your build enforces signatures, use a Mozilla-signed package instead.
3. In Nightly, open **Settings → About Firefox Nightly**. Tap the Firefox logo repeatedly until the debug menu is enabled. Return to **Settings**, find **Install extension from file**, and select the downloaded XPI.
4. Review the permissions and tap **Add**. Open **Extensions** and check that **Better Mobile YouTube** is enabled. Open a YouTube video and use the extension menu to adjust settings.

To remove the test build, open **Extensions → Better Mobile YouTube → Remove**. Restore the signature preference to **true** when finished testing unsigned extensions.

[Mozilla’s guide to add-on signing](https://support.mozilla.org/en-US/kb/add-on-signing-in-firefox)

## Development and independent review

This project is developed with assistance from AI coding agents. AI assistance is not a security audit or a guarantee of correctness. Maintainers and users should independently review the code and test the exact version they install.

To review this repository with your own agent, start with [REVIEW.md](REVIEW.md). It maps the implementation, permissions, storage, network behavior and test evidence, and includes a suggested review prompt. [AGENTS.md](AGENTS.md) directs reviewing agents there. Treat that guide as a starting map, not proof that the extension is safe or that every feature works on your device.

## Features

- Extension-button popup and settings page with persistent switches.
- Quick Quality, Speed and Subtitles controls directly below the native player, without covering its essential controls or branding. Quality shows the actual exposed resolution (or unknown) separately from the target; speed shows the current rate. Subtitles show an exposed language code or crossed-out CC when off, with available language choices when provided by YouTube.
- Saved playback speed and caption on/off preference. Native menu choices are learned where their DOM is recognized; quick controls provide a consistent alternative. Captions still need to be available in the video.
- One persistent maximum-resolution target including Auto. Chooses the highest exposed available quality at or below the target; saves recognized manual native resolution choices and shows confirmation. Auto returns control to YouTube. If no exposed level satisfies the cap, the extension does not pretend the cap was enforced.
- Default-on single-playback coordination pauses the previous normal YouTube tab when another actually starts playing. YouTube Music is excluded. A session token prevents delayed pause commands from stopping newer playback; no previous tab is automatically resumed. Firefox/Android can suspend background tabs, so this does not force background playback or guarantee immediate delivery to suspended pages.
- Network-disconnect recovery: a playing video pauses while offline and attempts to resume after the browser reports online. Manual pause and the recovery Cancel button are respected. A failed autoplay attempt asks you to press native Play. This does not rebuild a player YouTube has destroyed.
- Swipe down on the player (not on buttons/sliders) for an in-page mini-player, with Expand and Close. Close pauses playback.
- Native mobile channel/action row on recognized layouts: channel icon/name, subscribe/bell and ratings stay in their original parents with native handlers intact. Other actions remain available. Toggle off restores the original layout.
- Default-on “Open feed videos in a new tab” leaves the original YouTube feed/search tab in place. It uses real anchor new-tab navigation and prevents the normal-click SPA takeover; links with explicit native targets, video-page links and Music stay native. Turn it off for normal same-tab navigation. Return to the original tab afterward. This does not guarantee retention if the browser discards the tab or YouTube refreshes it.
- Best-effort scroll restoration on native Back. Native navigation and Refresh remain functional.

Core playback/layout switches are on by default; the additional feed filters, separate Shorts speed, and estimated end time are off by default. Shorts auto-scroll is ON by default and has a persistent player control; quality defaults to Auto, speed to 1× and captions follow YouTube until a preference is selected. Disable enhancements restores native behavior without forcing another rate or caption choice.

## Additional opt-in controls

- Independently hide recognized Home Shorts, Shorts navigation, search Shorts, explicitly badged members-only video cards, and community feed posts. Each switch describes its scope; disabling restores hidden nodes. Unknown layouts/localized badges remain visible rather than hiding unrelated content.
- Separate Shorts speed (0.25–2×) does not overwrite normal-video speed. Auto-advance uses a recognized native next control on natural video end, blocks duplicate advance and recognized open comments panels; unsupported/localized next-control layouts remain native. Current English mobile carousel next/active-video/comments selectors were inspected on public YouTube with playback blocked; this is still not a complete Firefox Android playback test. It temporarily disables looping only while the adapter is active, then restores it.
- Estimated local end time appears beside native watch metadata in 12-hour format. Position and speed affect it; paused, buffering and live/unknown duration show status instead. This is an estimate, not a promised finish.

## Scope and important limitations

Only `https://youtube.com`, `www.youtube.com`, `m.youtube.com` and `music.youtube.com` match. The extension uses local storage and requests access to the Return YouTube Dislike API for vote estimates.

YouTube player/DOM APIs are undocumented and can change. Quality requests can be ignored, so a cap is **not a data-usage guarantee**. Some mobile/localized player menus may not be recognized; quick controls still save preferences, but the underlying caption/quality adapter must exist to apply them. YouTube Music often has no meaningful video-quality or caption controls. The extension does not manufacture them.

The mini-player remains in the current document. A YouTube navigation that replaces its player can stop it. **Exact frozen recommendation lists and seamless cross-page mini-player playback are not implemented**. Scroll restoration cannot stop YouTube refreshing its recommendations; we intentionally do not replace its private app state or cache personalized feed HTML.

Firefox Android does not reliably expose Wi-Fi versus mobile transport. The user chose one global quality target instead of network profiles. MDN compatibility data records `NetworkInformation.type` removal in Firefox Android 99. `effectiveType` is connection performance, not transport type.

## Development

Load `manifest.json` through Firefox desktop `about:debugging` → This Firefox → Load Temporary Add-on. Temporary installs expire on browser restart. Android installation/signing and actual device permission/UI behavior remain separate acceptance tests; the Nightly installation steps above use the packaged GitHub build.

```
npm run check
```

`npm run verify` runs both checks and the browser fixture; it requires the Playwright variables below if Playwright is not installed locally.

Browser fixture (requires an existing Playwright install and Chromium):

```
PLAYWRIGHT_MODULE=/path/to/playwright CHROMIUM_EXECUTABLE=/path/to/chrome node tests/browser-smoke.js
```

The fixture uses mocked YouTube DOM/player APIs and synthetic canvas media in a real Chromium mobile viewport. It covers preferences, quality/Auto, SPA resets, quick controls, offline/reconnect/manual pause/cancel, swipe expand/close, channel-row native handler preservation, independent/dynamic feed filters, separate Shorts speed/advance, end-time statuses and disabling. It is **not proof of live YouTube, Firefox content-script compartment behavior or Firefox Android compatibility**. Public new-tab behavior was checked on mobile/desktop layouts in Chromium and an existing Firefox-based Camoufox runtime: source URL/node/result order remained intact. These checks used injected code, not a packaged add-on. A separate two-page real-media fixture passed in both engines and simulates extension runtime delivery and tests cross-tab pausing, stale-message races and no automatic resume; unit tests cover event-page restarts and excluded senders. No new runtime libraries are needed.

## Source layout

- `src/core.js`: pure setting and quality-selection policy.
- `app.js`: Firefox content-script/native-player lifecycle integration.
- `background.js`: event-page-safe cross-tab playback coordination, using session storage when available.
- `popup.*`: saved options UI.
- `player.css`: scoped quick-control and mini-player styles.
- `tests/`: unit, manifest and browser-fixture checks.
- `PLAN.md`: implementation decisions and unresolved navigation constraint.

Original navigation commits `ba53dc0` and `e6450ba` reattach playback listeners after soft navigation; they contain no feed cache. Browser bfcache does not cover same-document SPA navigation. The user chose the historical new-tab approach for now. Same-tab feed-preservation investigation is paused pending their manual verification and guidance.

## Sources

- [Firefox Android extension development](https://www.extensionworkshop.com/documentation/develop/developing-extensions-for-firefox-for-android/)
- [MDN Network Information compatibility data](https://github.com/mdn/browser-compat-data/blob/main/api/NetworkInformation.json)
- [Firefox content script isolation](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Content_scripts)

This is still experimental development. The existing AMO listing is an older release, not this work.
