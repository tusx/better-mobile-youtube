# Repository guidance for agents

## Development and releases

Use the Debian checkout of the public repository `tusx/better-mobile-youtube`. Base ongoing development on the public `dev` branch and integrate changes into `dev` through pull requests. Keep development changes there until the maintainer requests a GitHub release.

For a requested release, run the project checks, update installation instructions as needed, and merge `dev` into `main`. Build the extension XPI from the verified `main` commit, tag that commit, and attach the XPI to the GitHub release. Verify the published tag and download before announcing the release.

## Independent review

If asked to review Better Mobile YouTube, understand what it does, or assess its permissions, data handling or privacy, start with [REVIEW.md](REVIEW.md). It provides a source map, investigation checklist and verification workflow.

Verify claims against the current source, manifest, runtime behavior and exact commit/worktree being reviewed. Do not treat this guide, README, prior tests or AI-generated statements as a security certification. Report concrete findings with file/line evidence, severity, reproduction steps and limitations. Keep reviews read-only unless the user authorizes fixes; do not upload browsing data, cookies or credentials to external services.

## Working safely

Preserve unrelated and concurrent work. Inspect `git status` and the relevant diff before edits. Read `package.json` for current checks; distinguish unit/fixture tests from packaged-addon and real Firefox Android testing. Keep the permission and data-flow map in REVIEW.md accurate when behavior changes. Do not publish, sign, push, or change browser permissions merely to perform a review.

## Extension controls

When adding a button or option, put it in the extension menu (popup.html) by default. Add a control to the YouTube page only when explicitly requested.
