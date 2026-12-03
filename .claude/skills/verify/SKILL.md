---
name: verify
description: Build, launch, and drive Homebody in a headless browser to verify a change end-to-end.
---

# Verifying Homebody changes

Homebody is a browser SPA (Vite + React). Verification means driving it in a real browser, not running tests (there are none).

## Launch

```bash
npm run dev -- --port 5199 &   # Vite dev server
```

If 5199 is taken (e.g. a stale server), Vite silently falls back to the next port — check the startup log for the actual port so you don't drive old code.

## Drive

No Playwright in the repo, but the npx cache has it and system Chrome works as the browser (no browser download needed):

```js
// drive.mjs — run with plain `node drive.mjs` (NODE_PATH doesn't work for ESM; import by absolute path)
import { chromium } from "/Users/declanfitzsimons/.npm/_npx/e41f203b7505f1fb/node_modules/playwright/index.mjs";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } }); // iPhone-ish; app is mobile-first
```

If that npx cache path is gone, `npx playwright --version` re-resolves it; find the new hash with `ls -d ~/.npm/_npx/*/node_modules/playwright`.

## Gotchas

- First visit shows the **Welcome overlay** — dismiss via the "Get started" button before anything else (other selectors will match header buttons behind it and time out). Or skip it by seeding `homebody.welcomed.v1 = "1"` via `page.addInitScript`.
- Fresh localStorage means **no equipment owned**: equipment-gated rows (Pull-up, Dip, Row, Anti-Rotation) are locked/dropped from workouts. Seed `homebody.equipment.v1` via `page.addInitScript` if a flow needs them.
- Useful accessible names: "Start workout", "Stop workout", `How to do <name>` (the circled-? instructions button), `Add equipment for <name>` (the `+` on locked tiles), tiles are named after their movement and a tap opens its instructions (or, locked, the equipment prompt); the action button is `Done with set N of 3` / "Skip 10 seconds of rest". The stop-confirm dialog is `role=dialog` "Stop this workout?" with "Keep going" / "Stop" buttons.
- When spamming tiles to drive a full session, there is a **one-frame gap between phases** where neither the active tile nor the rest tile exists (React advances the phase in an effect). Retry a few times with a short wait instead of concluding the workout is done.
- Instructions and the equipment prompt close on overlay tap / Escape (as well as × / answering). Every other dialog (Onboarding, Warm up, Stop confirm, Workout complete) ignores both and closes only through its own buttons — verify by clicking the overlay corner and pressing Escape: it must stay.
- Layout invariant to probe: `document.body.scrollHeight > window.innerHeight` must be false (page never scrolls; only the rows column does).

## Flows worth driving

The workout runs *inside* the home rows (no separate page):

1. Start workout → the **Warm up first** dialog shows a short reminder (no list). Its Cancel backs out with no session; its "Start" button begins the session. Then tiles keep their 190px size; the row whose movement is in play gets an accent highlight band (tinted wash + 4px accent bar on the left), its pair partner stays lit, and other rows/captions dim to view-only. The highlighted row floats a standalone green **Click to / finish set** rounded rectangle right of the active tile (no container). Tapping it logs a set (it's the only way; tapping a tile opens instructions); it turns into the rest button — the same rectangle in cream, *Rest* over the countdown, no progress ring, tap = skip 10s ("Skip 10 seconds of rest"). The movement tile shows no rest overlay, just its set dots. Check it fits at 320px wide.
2. The header's Start button becomes a red **Stop workout** button during a session. There is no pause; nav between views leaves the clock running.
3. Stop workout mid-session opens the **StopConfirm** dialog; "Keep going" dismisses it with the session intact, "Stop" ends the session. Once the workout is complete, Stop ends immediately with no dialog.
4. Row swipe/chevrons/`+` are inert during a session; the circled `?` stays available on in-workout rows.
5. Scroll-follow: each movement grays out as soon as its own last rest runs out (the first of a pair grays while its partner finishes); finished rows stay in place grayed out (grayscale, filled set dots). The column only scrolls if the next pair isn't fully on screen (try a ~480px-tall viewport — the Third Pair triggers it), bringing its caption to the top; scrolling back up is never blocked. Completion or Stop glides back to the top. The previewed tiles aren't tappable until the rest ends; the rest tile stays tappable throughout.
6. Full session: alternate the set button and "Skip 10 seconds of rest"; phases advance down the page; a **Workout complete** dialog opens — Done ends the session.
7. Confirming Stop anytime → highlight and action button fade, rows un-dim and re-center on the live selection, Start workout pill returns.
