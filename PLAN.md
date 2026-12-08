# Firefox refactor plan

1. Keep the existing name/icon and Firefox-only package. Match HTTPS YouTube, www, mobile and Music only; no all-sites permission.
2. Add a keyboard/touch-accessible popup/settings page with saved preferences and feature switches.
3. Separate deterministic settings/network/quality policy from DOM/player integration. Replace recursive polling and indiscriminate button clicks with bounded lifecycle observers.
4. Persist manual playback speed and caption on/off choices, avoiding feedback from our own changes. Apply after navigation/media readiness; preserve native controls.
5. Updated user decision: one persistent global quality cap or Auto, learn recognized manual native choices and confirm briefly. No network-specific settings. Add quick Quality/Speed/Captions controls below native player. Add reconnect recovery preserving manual pause.
6. In-page swipe-down mini-player with restore/close controls. Retain native video/player rather than make a second playback stream. Navigation may destroy it; do not claim background or cross-page continuity.
7. Preserve back/forward scroll state without rewriting YouTube's private app state. Exact recommendation retention is unimplemented: reviewed original main/dev and navigation history (ba53dc0/e6450ba), which only reattach player listeners. Do not ship a misleading feed-freeze toggle; retained-tab navigation or a separate saved list requires a user decision.
8. Group native mobile channel/subscription/rating nodes using scoped CSS without reparenting interactive controls; preserve other native actions. Add clear ON/OFF descriptions for every menu switch.
9. Run unit tests, syntax/manifest validation and a real browser fixture exercising repeated navigation/settings/miniplayer/cancel. Real YouTube DOM/API and Firefox Android smoke remain separate acceptance stages.

No push, fork, publication, content download, ad bypass or new stream extraction.

10. Added independent opt-in Shorts/Home/search/nav/member/community filters, separate Shorts speed and default-ON persistent auto-scroll/native next adapter with comments/duplicate guards, and metadata end-time estimate with honest paused/buffering/live states. Synthetic dynamic/navigation coverage passes; actual mobile DOM support is adapter-dependent.

11. User selected default-ON new-tab feed-video navigation, adapted from historical beta. Preserve original tab, retain native browser tab creation, restore link attributes when disabled, exclude Music/watch/Shorts and explicit link targets. Pause same-tab feed-freezing investigation until user feedback; do not claim tab eviction or site refresh cannot occur.

12. Coordinate normal YouTube tabs on actual playing events using event-page messaging, persistent session token checks and serialized state. Music excluded. Never auto-resume prior tab; document Android background suspension. Unit and two-page media/runtime simulation pass.

## November 12 overlay / channel queue follow-up

- Verified live `www.youtube.com/watch` response uses `X-Frame-Options: SAMEORIGIN`; a full same-origin watch page including player/video loaded in a Chromium frame. Do not remove framing headers. Mobile/canonical-origin redirects can still block framing.
- Added experimental `watchOverlay` (off by default), retaining original new-tab behavior unless chosen. Owned iframe, down-arrow/first Back minimization, second Back native, same-origin video replacement, inner watch SPA history replacement, normal top-level non-video navigation. Child controls run only inside the named owned frame. Minimized layout uses native player with overlay controls.
- Added opt-in channel Play All Latest/Popular, loading channel continuation pages lazily rather than pretending the currently visible cards are all videos. User chose a separate Play All Shorts queue, exposed via a separate opt-in setting. Community posts excluded. Native channel sort/order preserved; parsing failures and pagination limits are explicit, no hidden subset success.
- Queues need overlay enabled, include Stop/Retry, cancel on manual video navigation, preserve minimized mode while advancing. No YouTube account playlists are created, no stream extraction or ad bypass.
- Verified 17 unit tests and Chromium fixture suites; overlay repeated inner SPA history, first/second Back and channel navigation also pass Firefox-based Camoufox desktop fixture. Public channel pagination checked live for Videos Latest/Popular and separate Shorts. Packaged Firefox extension compartments, real signed-in playback/autoplay and Firefox Android still require acceptance testing; do not describe these as verified.

### Pending Firefox Android acceptance: watch overlay

- With default settings, tap a feed video and confirm it opens in a new tab, not an overlay.
- On a real Android device running Firefox, enable the experimental watch overlay. Scroll the feed, note the visible cards and position, open a video, then follow two related videos inside the overlay.
- Press Android Back once: the overlay should minimize, reveal the same retained feed at the same scroll position, and not replay either prior iframe video. Press Back again: normal browser history should take over.
- Status: not yet run on Firefox Android. Desktop fixture results do not satisfy this check.
