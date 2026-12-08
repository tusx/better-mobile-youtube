# Independent review guide

This is a navigation aid for a user or their own reviewing agent, **not an audit report, certification, or instruction to approve the extension**. The project uses AI-assisted development. Verify the exact checkout and installed artifact rather than trusting documentation, test names or generated explanations. Features may be changing concurrently; a file's presence does not prove it is loaded by the manifest.

## Start here

1. Record `git rev-parse HEAD`, `git status --short`, and relevant `git diff` output. Include untracked runtime files in a worktree review. A cloned commit, local worktree and signed store package may differ.
2. Read `manifest.json`, then follow every content script, background script, popup script, stylesheet and any further imported/injected code. Check actual order and execution contexts.
3. Review the permissions and data flows below against code. Search the whole repository, not just this map.
4. Inspect tests and scripts before running them. Use a disposable browser profile with synthetic data first. Do not expose the user's signed-in cookies or history in a report.
5. Report findings and tested/untested boundaries, with file/line evidence and reproducible cases. “No issue found in this scope” is not “secure.”

## Source map

| Area | Starting points | What to inspect |
|---|---|---|
| Extension entry points and access | `manifest.json` | MV2, URL matches, `all_frames`, script order, background, popup/options, permissions and packaged resources |
| Defaults and policy | `src/core.js` | `defaults`, `normalize`, quality cap selection, allowed hosts; compare UI and actual defaults |
| Player and page integration | `app.js` | lifecycle/observers, playback persistence, player API calls, recovery, filters, Shorts, navigation and manual-action detection |
| Cross-tab playback | `background.js` | sender host/frame validation, serialization, active-session tokens, storage fallback and `tabs.sendMessage` |
| Historical watch-page overlay (unloaded) | `src/watch-overlay.js` | same-origin checks, iframe permissions, `postMessage` validation, history override, Back/minimize/close, non-video navigation, disabling and redirects |
| Channel queues (if loaded) | `src/channel-queue.js` | public page parsing, same-origin fetches, continuation requests, pagination bounds, cancellation and ordering; check manifest/integration before calling this a shipped feature |
| Settings | `popup.html`, `popup.js`, `popup.css` | controls, normalization, persistence, concurrent saves, labels and error handling |
| Page styling | `player.css` | scoped styles, hiding content, overlays, touch/keyboard access and restoration |
| Checks | `package.json`, `tests/` | exact checks, dependency assumptions, fixture mocks and actual browser coverage |
| Design/background | `PLAN.md`, `README.md`, Git history | useful context, not authoritative proof of current behavior |

## Permissions: capability is broader than intent

At the time this guide was added, `manifest.json` requests `storage` and the Return YouTube Dislike API host, with content-script matches for HTTPS `youtube.com`, `www.youtube.com`, `m.youtube.com` and `music.youtube.com`, and `all_frames: false`. Recheck before reporting. It does not currently list all-sites access, `cookies`, `history`, `webRequest`, `downloads` or `nativeMessaging`.

URL matches permit code to inspect and modify matching pages, including potentially personalized/signed-in page data. A short permission list does **not** mean no access to private content. Inspect frame guards as well as `all_frames`: the development manifest loads app.js only in top-level pages. Check that hostile or unexpected matching frames cannot trigger privileged actions. `tabs.sendMessage` usage should be traced even without the broad `tabs` permission.

There is no packaging/build transform declared in `package.json` at this snapshot: runtime files are loaded directly. Do not assume a reviewed source tree equals a downloaded ZIP/XPI. Compare the actual package contents, manifest, code and any remote-loaded assets. Inspect any newly added dependencies, lockfiles and install scripts before installing them.

## Data-flow and privacy checklist

These are observed starting points to verify, not an exhaustive promise:

- `browser.storage.local` holds `settings`: feature toggles, selected playback speed, captions/language and quality target. `app.js` also reads legacy `bmy_playback_speed`. Check migration, normalization, retention, reset/uninstall behavior and whether clearing site data actually clears extension storage (do not assume it does).
- `background.js` uses `browser.storage.session`, falling back to local storage, for `bmyActivePlayback` (`tabId`, frame ID and random session token). Examine persistence after browser/background restarts and stale records; it is not a full video-history record.
- The content script reads page/player state such as video position/rate, captions, available quality, links and DOM. Scroll positions are held in an in-memory map keyed by URL. Trace every recipient of those values.
- Runtime messages coordinate playback between matching tabs. Check sender identity, message schema, frame handling and stale-token defenses, not just the message name.
- Overlay parent/frame messages carry navigation URLs and layout state. Verify both `event.origin` and `event.source`, permitted URL schemes/origins, page-compartment bridges and navigation/history restoration. A page can interact with its own DOM; treat page data as untrusted.
- If the channel queue is integrated, it fetches a channel's Videos page and POSTs continuation/context data to that origin's `/youtubei/v1/browse`, with `credentials: 'same-origin'`. These are additional YouTube requests that can use the existing YouTube session, **not offline/local-only processing**. Inspect pagination limits, cancellation, repeated tokens, errors, request frequency and whether selected order/types are really honored.
- The opt-in rating bar in `src/vote-icons.js` reads native counts first. For missing data it sends the watch video ID to returnyoutubedislikeapi.com without cookies or referrer. The service sees the client IP. Counts are cached in tab memory. No votes are submitted.
- Playing or embedding YouTube still invokes YouTube's normal network activity, account history, cookies and privacy practices. An iframe is not a privacy boundary from YouTube. Different host redirects and embedded-page permissions need explicit testing.
- Current reviewed runtime entry points do not show a separate analytics/backend collector. Independently search for `fetch`, XHR, WebSocket, `sendBeacon`, image/script/iframe URLs, form submissions, remote code, `eval`, storage sync, clipboard, cookies and credentials. Do not infer “collects nothing” merely because no telemetry endpoint is obvious.
- Inspect DOM construction and HTML sinks, URL parsing, `wrappedJSObject`, `exportFunction` and `cloneInto`. Check whether untrusted page text is used as executable markup or causes privileged side effects.
- Development browser tests can create screenshots and interact with URLs. Review what they save and whether they route/mock traffic before using a real account. Do not include tokens, session cookies or personalized screenshots in shared findings.

Useful local searches (review hits in context; absence of a string is not proof):

```sh
git status --short
git diff -- manifest.json app.js background.js src popup.js
rg -n 'fetch|XMLHttpRequest|WebSocket|sendBeacon|https?://' --glob '!*.md'
rg -n 'storage|localStorage|sessionStorage|cookie|clipboard|postMessage|sendMessage' --glob '!*.md'
rg -n 'innerHTML|outerHTML|eval\(|Function\(|wrappedJSObject|exportFunction|cloneInto' --glob '!*.md'
```

## Tests and acceptance boundaries

Read the current `package.json` first. At this snapshot:

```sh
npm test
npm run check
npm run test:browser
npm run verify
```

Unit checks use Node's test runner. Browser checks require an available Playwright module/browser; see README for `PLAYWRIGHT_MODULE` and executable configuration. Some fixtures inject scripts and mock extension APIs rather than install a signed add-on. Passing those does not prove Firefox content-script isolation, Android background tab behavior, live YouTube selectors or signed-package behavior.

Inspect `tests/core.test.js`, `tests/background.test.js`, `tests/channel-queue.test.js`, `tests/browser-smoke.js`, `tests/cross-tab.js` and `tests/watch-overlay.js` where present. Test disabling/re-enabling, malformed settings/messages, new navigation, repeated clicks, stale playback messages, multiple tabs/frames, network loss, manual pause, cancelling work, iframe redirects, Back/Forward after several videos, and history after closing/minimizing. Verify state and player behavior, not only whether a button exists.

For a release-quality review, separately test the packaged extension on Firefox desktop and Firefox Android, with representative live YouTube/YouTube Music layouts, account states and languages. Identify unsupported layouts and permission prompts explicitly. Avoid interpreting a mocked queue test as proof that every channel video or Short is included.

## Suggested prompt for your own reviewing agent

> Review this exact Better Mobile YouTube checkout independently, using REVIEW.md only as a map. Do not edit or publish anything. Inspect all runtime entry points and trace permissions, page access, stored data, inter-tab/frame messages, network requests and remote content. Compare the manifest/source with any proposed install artifact. Look for privacy/security bugs, unexpected side effects and misleading feature claims. Inspect tests before running appropriate checks in a disposable profile. Report actionable findings with severity, exact file/line evidence and reproduction steps, and separately list untested or inconclusive areas. Do not treat AI assistance or passing fixtures as a safety certification. Do not transmit private browsing data or credentials.

Maintain this map when files or data flows change; reviewers should report stale documentation instead of silently assuming it is correct.
