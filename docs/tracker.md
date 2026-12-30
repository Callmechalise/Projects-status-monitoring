# Build Tracker

**Done:** 14 of 14 must-have · 23 of 24 total

**Next:** [S10 Sign-in and shared sync](#s10-sign-in-and-shared-sync), due 6 Jan

**Fest:** 14 Jan 2027

Status: ⬜ Not started · 🔵 In progress · 🔴 Blocked · ✅ Done

[PRD](prd.md) · [Feature list](featurelist.md) · [Plan](plan.md)

---

## Must have

### S1 Data and saving

Due 29 Dec · [plan](plan.md#s1)

| Status | ID | Feature |
|--------|----|---------|
| ✅ Done | [F12](featurelist.md#f12) | Saved data |

### S2 Projects

Due 30 Dec · [plan](plan.md#s2)

| Status | ID | Feature |
|--------|----|---------|
| ✅ Done | [F01](featurelist.md#f01) | Add, edit, delete project |
| ✅ Done | [F02](featurelist.md#f02) | Team details |
| ✅ Done | [F11](featurelist.md#f11) | Project list |

### S3 Progress and status

Due 30 Dec · [plan](plan.md#s3)

| Status | ID | Feature |
|--------|----|---------|
| ✅ Done | [F03](featurelist.md#f03) | Milestone checklist |
| ✅ Done | [F04](featurelist.md#f04) | Progress bar |
| ✅ Done | [F05](featurelist.md#f05) | Automatic status |

### S4 Updates, problems and links

Due 31 Dec · [plan](plan.md#s4)

| Status | ID | Feature |
|--------|----|---------|
| ✅ Done | [F06](featurelist.md#f06) | Update log |
| ✅ Done | [F07](featurelist.md#f07) | Problems and help |
| ✅ Done | [F08](featurelist.md#f08) | Proof links |

### S5 Dashboard

Due 31 Dec · [plan](plan.md#s5)

| Status | ID | Feature |
|--------|----|---------|
| ✅ Done | [F09](featurelist.md#f09) | Dashboard |
| ✅ Done | [F10](featurelist.md#f10) | Needs attention list |

### S6 Backup and responsive check

Due 1 Jan · [plan](plan.md#s6)

| Status | ID | Feature |
|--------|----|---------|
| ✅ Done | [F13](featurelist.md#f13) | Backup and restore |
| ✅ Done | [F14](featurelist.md#f14) | Responsive layout |

---

## Should have

### S7 Automatic backup, search, filter and sort

Due 6 Jan · [plan](plan.md#s7)

| Status | ID | Feature |
|--------|----|---------|
| ✅ Done | [F15](featurelist.md#f15) | Search |
| ✅ Done | [F16](featurelist.md#f16) | Filter and sort |
| ✅ Done | [F20](featurelist.md#f20) | Automatic daily backup |

### S8 Contact, settings and CSV import

Due 6 Jan · [plan](plan.md#s8)

| Status | ID | Feature |
|--------|----|---------|
| ✅ Done | [F17](featurelist.md#f17) | CSV import |
| ✅ Done | [F18](featurelist.md#f18) | Quick contact |
| ✅ Done | [F19](featurelist.md#f19) | Edit milestone settings |

### S10 Sign-in and shared sync

Due 6 Jan · [plan](plan.md#s10)

| Status | ID | Feature |
|--------|----|---------|
| 🔵 In progress | [F24](featurelist.md#f24) | Sign-in and shared sync (site is live; shared list passes node tests/sync.test.js; notes added to one project on two devices are both kept, checked with node tests/browser.js; the lead published the new Firebase rules on 30 Dec; waiting for a check with two accounts and the phone) |

---

## Nice to have

### S9 Extras

Due 6 Jan · [plan](plan.md#s9)

| Status | ID | Feature |
|--------|----|---------|
| ✅ Done | [F21](featurelist.md#f21) | Summary report |
| ✅ Done | [F22](featurelist.md#f22) | CSV export |
| ✅ Done | [F23](featurelist.md#f23) | Dark mode |

---

## How finished features were checked

- **F01 Add, edit, delete project:** 29 Dec, Brave: add, edit, delete; blank title or no leader is refused; dismissing the confirmation keeps the project; a category typed under Other is saved to the list and survives a restart. Code: `index.html`, `js/app.js`, `js/store.js`.
- **F02 Team details:** 29 Dec, Brave: members, roles, phones, leader and mentor save and survive a restart. Code: `index.html`, `js/app.js`, `js/store.js`.
- **F03 Milestone checklist:** 29 Dec, Brave: ticking records the date, updates progress and survives a restart; unticking clears the date; a failed save leaves the box unticked. 30 Dec, Brave: Done opens the project list and the ticks survive a reload. Code: `index.html`, `js/app.js`.
- **F04 Progress bar:** 29 Dec, Brave: weighted percentage shows on the list and project screens. Code: `js/logic.js`, `js/app.js`, `css/style.css`.
- **F05 Automatic status:** 29 Dec: node tests/logic.test.js covers every status rule and its date limits; all four statuses seen in Brave. Code: `js/logic.js`, `js/app.js`, `css/style.css`.
- **F06 Update log:** 29 Dec, Brave: dated notes save, newest first; last updated changes; blank notes are refused. 30 Dec, Brave: the Updates screen lists every project's notes (yellow) and problems (red), newest first, with nothing to edit; no sideways scrolling at 360 and 1366 px; node tests/logic.test.js and tests/browser.js check the order, by time within a day. Code: `index.html`, `js/app.js`, `js/logic.js`, `css/style.css`.
- **F07 Problems and help:** 29 Dec, Brave: added with a type and blocking mark; an open blocker turns the project Blocked; resolving it clears that. Code: `index.html`, `js/app.js`, `js/logic.js`.
- **F08 Proof links:** 29 Dec, Brave: labelled links are set to open in a new tab; anything but http or https is refused; node tests/logic.test.js. Code: `index.html`, `js/app.js`, `js/logic.js`.
- **F09 Dashboard:** 29 Dec, Brave: status counts, average progress and days left; node tests/logic.test.js checks the numbers. Code: `index.html`, `js/app.js`, `js/logic.js`, `css/style.css`.
- **F10 Needs attention list:** 29 Dec, Brave: Blocked first, then At risk, each with its reason; order covered by node tests/logic.test.js. Code: `js/app.js`, `js/logic.js`.
- **F11 Project list:** 29 Dec, Brave: table from 1025 px, cards up to 1024 px, no sideways scrolling. Code: `js/app.js`, `css/style.css`.
- **F12 Saved data:** 29 Dec: node tests/store.test.js; project entered in the form survived a Brave restart, opened from disk. Code: `index.html`, `js/store.js`, `js/app.js`.
- **F13 Backup and restore:** 29 Dec, Brave: a backup restores exactly (also restored in Firefox); restoring asks first; damaged files are refused; unreadable saved data can be recovered; node tests/store.test.js. Code: `js/store.js`, `js/app.js`, `index.html`.
- **F14 Responsive layout:** 29 Dec, Brave: 6 screens at 7 widths from 360 to 1920 px with very long text, no sideways scrolling; Firefox at 360 and 1366 px. Code: `css/style.css`, `js/app.js`.
- **F15 Search:** 30 Dec, Brave: typing part of a title or member name narrows the list, and the search box keeps its cursor; node tests/logic.test.js. Code: `index.html`, `js/app.js`, `js/logic.js`, `css/style.css`.
- **F16 Filter and sort:** 30 Dec, Brave: status and category filters combine with search, and progress sorts the list; choices stay after opening a project; no sideways scrolling at 360 and 1366 px; node tests/logic.test.js covers every sort order. Code: `index.html`, `js/app.js`, `js/logic.js`, `css/style.css`.
- **F20 Automatic daily backup:** 30 Dec, Brave with a stand-in server: off by default; turning it on downloads a backup that loads again; reloading the same day downloads nothing more; a new day downloads again; node tests/logic.test.js and tests/sync.test.js. Code: `js/app.js`, `js/logic.js`, `js/sync.js`.
- **F17 CSV import:** 30 Dec, node tests/browser.js in Brave: the template downloads; a bad row refuses the whole file and names the row; import asks first; titles already in the list are skipped; node tests/logic.test.js covers quotes, commas and damaged files. Code: `js/app.js`, `js/logic.js`.
- **F18 Quick contact:** 30 Dec, node tests/browser.js in Brave: the leader's number in the list and every member's number on the project page have call and WhatsApp links; node tests/logic.test.js covers number formats. Not tried on a real phone. Code: `js/app.js`, `js/logic.js`, `css/style.css`.
- **F19 Edit milestone settings:** 30 Dec, node tests/browser.js in Brave: names, weights and target dates save; weights that do not total 100 are refused; a redraw keeps half-typed changes. Code: `js/app.js`, `css/style.css`.
- **F21 Summary report:** 30 Dec, node tests/browser.js in Brave: 30 projects print on one A4 page, also from dark mode and a phone width; no phone numbers. Code: `js/app.js`, `css/style.css`.
- **F22 CSV export:** 30 Dec, node tests/browser.js in Brave: the file holds every project; node tests/logic.test.js covers quotes and formulas. Not opened in Excel. Code: `js/app.js`, `js/logic.js`.
- **F23 Dark mode:** 30 Dec, node tests/browser.js in Brave: the choice survives reopening; screens looked at in Brave. Code: `js/app.js`, `css/style.css`.
