# Simulator smoke

A check that the iPhone app, built from a commit, opens and reaches the live backend, run by Claude on an Expo cloud simulator (the Expo connector).
It answers "is everything set up?" for the apps, as `npm run test:smoke` does for the web and `npm run launch:check` does for the accounts.

## When to run it

- After a change to native code, `app.json` or `eas.json`, before a store release.
- When a new app is first set up, once the launch check is green.
- Not for day-to-day changes: the web check at phone sizes covers those.

## What it costs

Expo Simulators are billed at $0.10 a minute after the 60 minutes a month the paid plans include (until 2027).
One run takes about five minutes.
Each run uses a usage budget (`usage_budget_create`), a session with `maxDurationMinutes: 15` and `maxIdleTimeMinutes: 5`, and ends with `simulator_stop`.

## The build

The `simulator` profile in `eas.json` builds an app the iOS Simulator can run (no signing) and an Android APK.
Build it from the commit with the Expo connector's `build_run` (platform `IOS`, profile `simulator`, the branch or SHA), or reuse a finished one from `build_list` (`simulator: true`) for the same commit.

## The flow

Every step finds its view by accessibility label, which the kit already sets from each label: no `testID`s needed.
Each step takes a screenshot with a note.

1. Start the session with the build (`simulator_start`, `buildId`), and wait until it is `IN_PROGRESS`.
2. The launch screen gives way to onboarding's opening (a coaching app): find "Skip setup and look around" and tap it; an app without onboarding opens on sign-in.
   Fails if the app is still on its launch screen after 20 seconds (the fonts or the session never came in).
3. Sign-in: find "Email", "Password" and "Sign in".
4. The backend is live: no "Can't reach" screen.
   If it shows, the app can't reach `expo.extra.apiUrl` or the API has no database; the launch check's "The apps' backend" item says which.
5. Sign-in providers match `/api/health`: "Continue with Google" shows when `google` is on there, and Sign in with Apple when `apple` is.
6. Tap "Create an account": its fields show.
7. Stop the session, and put the screenshots and a pass or fail for each step in the PR or the release notes.

It never signs in or creates an account, so it writes nothing to production.
