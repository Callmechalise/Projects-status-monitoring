# Plan: Project Showcase Tracker

**Linked docs:** [PRD](prd.md) (why and rules) · [Feature list](featurelist.md) (what) · [Tracker](tracker.md) (current state)

Progress is recorded only in the tracker, not here. A feature is finished when its "Done when" in the feature list has been checked in a browser.

**Decided 29 December 2026:** the laptop is the main device and the phone is used for updates, so data syncs through Firebase. The layout must work on phones from 360 px.

## P0: by 1 January 2027

### <a id="s1"></a>S1: Data and saving (29 Dec)
- Features: [F12](featurelist.md#f12)
- Rules: [data model](prd.md#9-data-model), [technical approach](prd.md#10-technical-approach)
- Build: `index.html`, `css/style.css`, `js/store.js`; default settings, load and save.

### <a id="s2"></a>S2: Projects (30 Dec)
- Features: [F01](featurelist.md#f01), [F02](featurelist.md#f02), [F11](featurelist.md#f11)
- Rules: [screens](prd.md#8-screens), [data model](prd.md#9-data-model)
- Build: add/edit form, delete with confirmation, table on laptop, cards on phone.

### <a id="s3"></a>S3: Progress and status (30 Dec)
- Features: [F03](featurelist.md#f03), [F04](featurelist.md#f04), [F05](featurelist.md#f05)
- Rules: [milestones and progress](prd.md#6-milestones-and-progress), [status rules](prd.md#7-status-rules)
- Build: pure functions in `js/logic.js`, tested by `node tests/logic.test.js`.

### <a id="s4"></a>S4: Updates, problems and links (31 Dec)
- Features: [F06](featurelist.md#f06), [F07](featurelist.md#f07), [F08](featurelist.md#f08)
- Rules: [screens](prd.md#8-screens), [non-functional requirements](prd.md#11-non-functional-requirements)
- Build: project detail screen; accept only `http`/`https` links.

### <a id="s5"></a>S5: Dashboard (31 Dec)
- Features: [F09](featurelist.md#f09), [F10](featurelist.md#f10)
- Rules: [screens](prd.md#8-screens), [status rules](prd.md#7-status-rules)
- Build: status counts, average progress, days left, Needs attention list with reasons.

### <a id="s6"></a>S6: Backup and responsive check (1 Jan)
- Features: [F13](featurelist.md#f13), [F14](featurelist.md#f14)
- Rules: [technical approach](prd.md#10-technical-approach), [non-functional requirements](prd.md#11-non-functional-requirements)
- Build: JSON export, validated import that asks before replacing, check at 360 px and laptop width.

**Gate:** every P0 feature is Done in the tracker. Enter real projects on 2 January.

## P1: 3 to 6 January, only if P0 is stable

### <a id="s7"></a>S7: Automatic backup, search, filter and sort
- Features: [F20](featurelist.md#f20), then [F15](featurelist.md#f15), [F16](featurelist.md#f16)
- Rules: [screens](prd.md#8-screens), [risks](prd.md#13-risks)

### <a id="s8"></a>S8: Contact, settings and CSV import
- Features: [F18](featurelist.md#f18), [F19](featurelist.md#f19), [F17](featurelist.md#f17)
- Rules: [screens](prd.md#8-screens), [core workflow](prd.md#5-core-workflow)
- CSV import comes after the 2 January entry, so that entry is by form. Move F17 into P0 if typing about 30 projects is too slow.

### <a id="s10"></a>S10: Sign-in and shared sync (added 29 Dec, shared from 30 Dec)
- Features: [F24](featurelist.md#f24)
- Rules: [technical approach](prd.md#10-technical-approach)
- Build: `js/cloud.js`, `js/sync.js`, `firestore.rules`; then put the app at a web address the phone can open.

## P2: only if time remains before 7 January

### <a id="s9"></a>S9: Extras
- Features: [F21](featurelist.md#f21), [F22](featurelist.md#f22), [F23](featurelist.md#f23)

## Freeze: 7 to 13 January
Bug fixes only, no new features. See the [timeline](prd.md#12-timeline).
