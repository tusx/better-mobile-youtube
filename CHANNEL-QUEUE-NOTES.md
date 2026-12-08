# Channel Play All feasibility and adapter

Verified 2026-11-12 against public desktop `www.youtube.com/@NASA/videos`:
- The channel Videos tab exposes Latest and Popular sort continuation tokens.
- Both sorts returned 31 videos across two real browse pages with different correct first-video ordering.
- `src/channel-queue.js` follows that chosen sort lazily, fetching additional browse pages as playback needs them rather than claiming the initially visible cards are the entire channel.
- Eight focused tests cover extraction, scope, cancellation, pagination bounds, duplicates, retry and sort selection.

Integration contract: `await BMYChannelQueue.create({url, order})`, then `await queue.next()` yields a video descriptor or null. `cancel()` aborts in-flight continuation requests. Errors must be shown, not treated as successful completion. Start a fresh queue on a new Play All click; cancel on ordinary video or non-video navigation as appropriate. Never silently continue a stale channel queue.

The data API is undocumented and may change. No API key, media URL or stream extraction is used. Only public channel/browse metadata is read. Mobile-origin redirects and actual packaged Firefox Android playback remain to be verified.

Shorts and streams are separate channel tabs, not automatically part of the Videos-tab sort. A globally mixed latest/popular queue needs a defined merge policy and reliable cross-type ranking; do not silently append Shorts under a claim of globally sorted all-content playback. Text/image community posts are not playable videos. The user subsequently chose a separate Shorts queue, implemented via `type: "shorts"`. This follows the Shorts tab’s native ordering rather than merging with normal videos. Real pagination verified on MrBeast: 61 Shorts over two pages. Community posts remain excluded.

`src/channel-controls.js` adds the opt-in buttons on channel Videos pages and listens to overlay end/manual events. Browser fixture verifies queue progression, separate Shorts, retry, manual cancellation, stale request cancellation and disabled settings. Controls require `watchOverlay` and `playAllButtons`; `playAllShorts` exposes the separate Shorts button.
