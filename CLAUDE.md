# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- Run the app: open `index.html` in a browser. There is no build, lint or install step.
- Run all tests: `node --test`
- Run one test file: `node tests/store.test.js` (plain `node:assert` scripts)
- Test every screen: `node tests/browser.js`, about 30 seconds, in a hidden Brave with made-up data and no access to the real database. `node --test` does not run it, so run it by hand after changing `js/app.js`, `js/sync.js` or the CSS.

Scripts in `js/` share globals and load in the order listed in `index.html`. Files under test end with a `module.exports` guard so Node can load them.

In `js/app.js`, `render()` picks the screen from the URL hash (`#/` for the dashboard, `#/projects`, `#/project/<id>`, `#/updates`, `#/report`, `#/new`, `#/edit/<id>`, `#/settings`). Make every data change through `commit()`, which saves before updating the screen's state, and build DOM with `el()`, which adds saved text as plain text. `parseData()` in `js/store.js` checks saved data and imported backups against `PROJECT_SHAPE` and `SETTINGS_SHAPE`; when adding a field, add it there too and fill it in for older data, or existing data will be refused. On the project page, change data through `updateProject()` and create forms with `addForm()`, which keeps half-typed text when the page redraws. Progress and status rules are pure functions in `js/logic.js` that take the milestones and today's date as arguments.

## Where to look

The feature ID (F01 to F24) connects all four docs. `grep -rn "F07" docs/` returns a feature's requirement, plan step and current state.

- Why, rules, data model: `docs/prd.md`
- What, and "Done when" criteria: `docs/featurelist.md`
- When and how, steps S1 to S10: `docs/plan.md`
- Current state, code files, how it was checked: `docs/tracker.md`

Build status is kept in two files that must agree: `docs/tracker.md` is for Claude, and `docs/tracker.html` is the page the user reads. Never delete either. In the same change as a feature's code, update both:

- `tracker.md`: the feature's row, the "Done" counts and "Next" line at the top, and, once finished, its entry under "How finished features were checked".
- `tracker.html`: the feature's line in the `FEATURES` array. Counts and the next step are calculated.

Mark a feature Done only after checking its "Done when". `tests/tracker.test.js` fails if the two files disagree on status or counts.

## What this is

A tracker for the showcase lead, and the few people the lead gives an account, to monitor about 30 student projects before the fest on 14 January 2027. It must show which projects need attention, how far along each is, and what help each team needs. The laptop is the main device and the phone is used for updates, so every screen must work on both.

## Architecture constraints

- Plain HTML, CSS and JavaScript. No framework, build step or SDK. Firebase (Auth and Firestore) is called by REST from `js/cloud.js`.
- The app must work both on GitHub Pages and when `index.html` is opened directly from disk. Browsers block ES module imports over `file://`, so use classic `<script>` tags, and use relative paths.
- All data lives in `localStorage`, shaped as `Project` and `Settings` (PRD section 9). After sign-in it syncs to one Firestore document, `trackers/shared`, which every account listed in `firestore.rules` can see and change. JSON export/import is the only backup, so changes to the stored shape must still load existing data and older exports.
- Local first: every save goes to `localStorage`, then `js/sync.js` merges it with the online copy. `mergeData()` compares both sides with the last synced copy (`showcase-synced`), so never write that key except after a successful read or write online. Online writes carry the `updateTime` they were based on and are retried if another device saved first. `tests/sync.test.js` runs these scripts against a fake Firestore.
- `sw.js` lets the hosted app open offline. Add every new file that `index.html` loads to its `FILES` list; `tests/sync.test.js` checks this.
- The page code cannot protect data; `firestore.rules` does. Rules are pasted into the Firebase console by hand, so changing the file alone changes nothing.
- Milestone names, weights, target dates and the fest date come from `Settings`. Projects store only milestone `id`, `done` and `doneOn`.

## Domain rules

- Progress and status are calculated, never stored or typed. Progress is the sum of the weights of completed milestones.
- Status is the first match, in this order: Ready, Blocked, At risk, On track (exact rules in PRD section 7). A project with all milestones done is therefore Ready even if a blocking problem is open.
- The "no update for more than 3 days" rule counts from `addedOn` for a project with no updates.
- The Needs attention list shows Blocked first, then At risk, each with its reason.
- Status is always shown as text as well as colour.

## Requirements that are easy to miss

- Typed or imported text is rendered as plain text, never as HTML. Proof links are user data too: allow only `http`/`https` URLs.
- No sideways scrolling at 360 px. The project list is cards on phones and a table on laptops.
- Import asks before replacing current data; deleting a project asks for confirmation.
- Never commit real student names or phone numbers, including in sample data or exported backups.

## Scope and timeline

P0 is due 1 January 2027 and P1 by 6 January. From 7 January only bug fixes are allowed, no new features. Separate roles or private project lists, team self-service, judging, fest-day stall management, file uploads and notifications are out of scope.
