# Feature List: Project Showcase Tracker

**Linked docs:** [PRD](prd.md) (why and rules) · [Plan](plan.md) (when and how) · [Tracker](tracker.md) (current state)

**Priority:** P0 = must have (by 1 Jan), P1 = should have (by 6 Jan), P2 = only if time remains.

## P0: Must have

| ID | Feature | Done when |
|----|---------|-----------|
| <a id="f01"></a>F01 | Add, edit, delete project | Title and team leader are required; delete asks for confirmation; choosing the category "Other" lets a new category be typed, which stays in the list for every project |
| <a id="f02"></a>F02 | Team details | Members, roles, phone numbers, leader and mentor can be saved |
| <a id="f03"></a>F03 | Milestone checklist | Ticking a milestone records the date and updates progress; Done returns to the project list with the ticks saved |
| <a id="f04"></a>F04 | Progress bar | Shows the weighted percentage on list and detail screens |
| <a id="f05"></a>F05 | Automatic status | Follows the status rules in the PRD |
| <a id="f06"></a>F06 | Update log | A dated note can be added; newest appears first; "last updated" changes; a read-only Updates screen lists every project's notes (yellow) and problems (red), newest first |
| <a id="f07"></a>F07 | Problems and help | Add a problem with type (hardware, budget, technical, team, other), mark as blocking, resolve it |
| <a id="f08"></a>F08 | Proof links | Add labelled GitHub, photo and video links that open in a new tab |
| <a id="f09"></a>F09 | Dashboard | Shows status counts, average progress and days left to 14 Jan |
| <a id="f10"></a>F10 | Needs attention list | Lists Blocked first, then At risk, with the reason for each |
| <a id="f11"></a>F11 | Project list | Cards on phone, table on laptop |
| <a id="f12"></a>F12 | Saved data | Data remains after closing and reopening the browser |
| <a id="f13"></a>F13 | Backup and restore | Export to JSON; import asks before replacing current data |
| <a id="f14"></a>F14 | Responsive layout | No sideways scrolling at 360 px |

## P1: Should have

| ID | Feature | Done when |
|----|---------|-----------|
| <a id="f15"></a>F15 | Search | Finds projects by title or member name |
| <a id="f16"></a>F16 | Filter and sort | Filter by status and category; sort by progress or last update |
| <a id="f17"></a>F17 | CSV import | Adds many projects at once from a spreadsheet template |
| <a id="f18"></a>F18 | Quick contact | Tapping a phone number starts a call; WhatsApp link available |
| <a id="f19"></a>F19 | Edit milestone settings | Target dates and names can be changed; weights must total 100 |
| <a id="f20"></a>F20 | Automatic daily backup | With its switch in Settings on, the first sync of the day, even a failed one, downloads a backup; off by default and set per device |
| <a id="f24"></a>F24 | Sign-in and shared sync | Only accounts the lead has allowed can open the data; a project added or changed by one account appears for the others, on every device |

## P2: Nice to have

| ID | Feature | Done when |
|----|---------|-----------|
| <a id="f21"></a>F21 | Summary report | Printable one-page status report for faculty |
| <a id="f22"></a>F22 | CSV export | Project list opens in a spreadsheet |
| <a id="f23"></a>F23 | Dark mode | Toggle is remembered |

## Not now
Separate roles or private project lists, team self-service, judging and scores, fest-day stall tracking, file uploads, notifications.

## Build order
1. Data model and saving (F12)
2. Add and list projects (F01, F02, F11)
3. Milestones, progress and status (F03 to F05)
4. Updates, problems and links (F06 to F08)
5. Dashboard (F09, F10)
6. Backup and mobile polish (F13, F14)
7. P1, then P2
