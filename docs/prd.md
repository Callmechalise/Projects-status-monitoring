# PRD: Project Showcase Tracker

**Linked docs:** [Feature list](featurelist.md) (what) · [Plan](plan.md) (when and how) · [Tracker](tracker.md) (current state)

**Owner:** Showcase lead (also the builder)
**Fest date:** Thu 14 January 2027
**Written:** 29 December 2026

## 1. Problem
About 30 project teams are preparing for the showcase. The lead needs to know how each one is progressing, which are stuck and which need attention, early enough to act before the fest.

## 2. Goal
A simple, responsive web tracker that answers, within a minute:
1. Which projects need my attention today?
2. How far along is each project?
3. What help does each team need?

### Success measures
- All projects entered by 2 January.
- No project goes more than 3 days without an update.
- Logging one update takes under 1 minute on a phone.
- By 13 January, every project is Ready or has a known fallback plan.

## 3. User
The showcase lead, and the few people the lead gives an account. Everyone who signs in sees and can change the same projects. Updates are collected by visit, call or chat and entered.

## 4. Scope
**In scope (before the fest):** project and team details, milestones and progress, problems and help requests, proof-of-work links, dashboard, search and filters, backup.

**Out of scope:** separate roles or private project lists, team self-service, judging and scoring, fest-day stall management, file uploads, automatic notifications, a custom backend server.

**Changed 29 December 2026:** admin sign-in and sync between phone and laptop were added, using Firebase.

**Changed 30 December 2026:** several accounts can share one project list. The lead allows each account in the Firebase rules.

## 5. Core workflow
1. Add projects (by form or CSV import).
2. Open the dashboard. Projects needing attention are listed first.
3. Talk to a team.
4. Open the project, tick milestones, add a note, log or resolve problems.
5. Export a backup at the end of the day.

## 6. Milestones and progress
Every project uses the same five milestones. The dates are editable defaults.

| # | Milestone | Weight | Target date |
|---|-----------|--------|-------------|
| 1 | Idea and scope fixed | 10% | 1 Jan |
| 2 | Design and materials ready | 15% | 4 Jan |
| 3 | Core build working | 40% | 8 Jan |
| 4 | Tested and bugs fixed | 20% | 11 Jan |
| 5 | Demo ready (poster, pitch, demo) | 15% | 13 Jan |

Progress is the sum of the weights of completed milestones.

## 7. Status rules
Status is calculated, not typed. The first matching rule wins.

| Status | Rule | Colour |
|--------|------|--------|
| Ready | All milestones done | Blue |
| Blocked | At least one open problem marked "blocking" | Red |
| At risk | An unfinished milestone is past its target date, or no update for more than 3 days | Amber |
| On track | Everything else | Green |

For a new project, the 3 days count from the date it was added. Each status also shows its name as text, so colour is not the only signal.

## 8. Screens
1. **Dashboard:** count of projects per status, average progress, days left, "Needs attention" list.
2. **Projects:** cards on phones, table on laptops, with search, filter and sort.
3. **Project detail:** team, milestones, problems, links, update history.
4. **Updates:** every project's update notes (yellow) and problems (red), newest first, read only.
5. **Add/Edit project:** one short form.
6. **Settings:** milestone names, weights and dates, backup and restore, CSV export and import, dark mode.
7. **Report:** one printable page for faculty, opened from the dashboard, without phone numbers.

## 9. Data model
```
Project {
  id, title, category, description, mentor, addedOn, lastUpdatedOn
  members:    [{ name, role, phone, isLeader }]
  milestones: [{ id, done, doneOn }]
  problems:   [{ id, text, type, blocking, status, createdOn, at, resolvedOn }]
  links:      [{ label, url }]      // GitHub, Drive photos, demo video
  updates:    [{ date, at, note }]     // at: exact time, missing on older entries
}
Settings { festDate, milestones: [{ id, name, weight, targetDate }], categories }
```

## 10. Technical approach
- Plain HTML, CSS and JavaScript. No framework and no build step.
- Data is saved in the browser (`localStorage`) and synced to one Firestore document after sign-in.
- JSON export and import for backup.
- Hosted free on GitHub Pages, or opened directly on the laptop.

**Sync:** each device keeps its own copy, so it works offline after the first sign-in and syncs when it is back online. If the same project was changed on two devices, new notes, links, problems and ticks are kept from both; the app asks only when both changed the same detail, such as the title.

## 11. Non-functional requirements
- Works from 360 px wide screens to desktop.
- Loads in under 2 seconds on a normal connection.
- Buttons are easy to tap, and text is readable without zooming.
- Text typed or imported is shown as plain text, never run as HTML.
- No real student names or phone numbers are committed to the GitHub repository.

## 12. Timeline
| Dates | Work |
|-------|------|
| 29 Dec to 1 Jan | Build the must-have features |
| 2 Jan | Enter all projects and start using it |
| 3 to 6 Jan | Add should-have features if time allows |
| 7 to 13 Jan | Use only; fix bugs, no new features |
| 14 Jan | Fest |

## 13. Risks
| Risk | Mitigation |
|------|------------|
| Building eats into monitoring time | Ship must-haves by 1 Jan |
| Data lost | Export daily; automatic daily download can be turned on |
| Updates go stale | "Needs attention" list flags them |
| Teams report optimistic progress | Ask for a photo, commit or video before ticking a milestone |

## 14. Assumptions to confirm
- The laptop is the main device; the phone is used for updates and stays in sync.
- All projects share the same milestones.
- Proof of work is stored as links, not uploaded files.
