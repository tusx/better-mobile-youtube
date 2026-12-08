# Repository guidance for agents

These instructions apply only to work on Better Mobile YouTube, including contributions from a fork or clone of this repository. Their scope ends at this project’s boundary.

Better Mobile YouTube is a Firefox extension for people who want more control over playback and their YouTube feed, especially on Android. A person who opens a video should still recognize YouTube and be able to use its own controls. Start with the README for feature context and `manifest.json` to see which scripts actually run on each site.

## Design and settings

- Put new controls in the extension menu. Give each optional behavior a labeled toggle there. Use a selector for a value such as speed or resolution, with a way to follow YouTube’s normal behavior. Do not add buttons, toolbars, or settings panels to the site.
- Preserve the native layout, navigation, player controls, and touch gestures. For example, a feed filter should hide only matching cards and restore them when disabled. Leave unfamiliar layouts alone. If a request requires a visible page change, agree on its scope first and keep it limited to that feature.
- Define defaults and normalize stored values in `src/core.js` so older installations retain their preferences. Match the input ID in `popup.html` to the setting key and use the existing storage flow in `popup.js`.
- Apply settings to the current page without a reload where feasible. Respect the global enable switch. When a feature turns off, remove its effects. Check navigation to a second video and Back so handlers, timers, and inserted elements do not accumulate.

## Contributing changes

Start from the current upstream `dev`. In a fork, create a focused branch based on that commit, push it to your fork, and open a pull request targeting upstream `dev`. Keep each commit about one change and use a subject that describes its effect, such as “Restore hidden feed cards when the filter is disabled.”

For code changes, run `npm run check`. For changes to playback, navigation, or page behavior, also run `npm run test:browser` with the Playwright setup described in the README. Exercise the affected option both on and off. For Android-specific behavior, record which paths you tested in Firefox Nightly on Android and which you tested only with fixtures.

In the pull request, describe the user-visible effect, the setting and its default, and the checks you actually ran. Call out permission changes. Keep generated packages and unrelated local files out of the commit.

When an agent opens a pull request, credit both participants in the description. Name the agent that did the work and describe its contribution. Credit the person who requested the change using the name or handle they approved for public use. If they have not approved a public identifier, credit them as “the contributor who requested this change.” For example, with permission to use a handle: “Requested by @handle. Implemented by Codex.” Adjust the roles to reflect who actually wrote, tested, or reviewed the change.

## Independent review

If asked to review Better Mobile YouTube, understand what it does, or assess its permissions, data handling or privacy, start with [REVIEW.md](REVIEW.md). It provides a source map, investigation checklist and verification workflow.

Verify claims against the current source, manifest, runtime behavior and exact commit/worktree being reviewed. Do not treat this guide, README, prior tests or AI-generated statements as a security certification. Report concrete findings with file/line evidence, severity, reproduction steps and limitations. Keep reviews read-only unless the user authorizes fixes; do not upload browsing data, cookies or credentials to external services.

## Working safely

Preserve unrelated and concurrent work. Inspect `git status` and the relevant diff before edits. Read `package.json` for current checks; distinguish unit/fixture tests from packaged-addon and real Firefox Android testing. Keep the permission and data-flow map in REVIEW.md accurate when behavior changes. Do not publish, sign, push, or change browser permissions merely to perform a review.
