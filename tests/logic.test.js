const assert = require('node:assert');
const { projectProgress, projectStatus, isWebUrl, dashboardSummary, addCategory } = require('../js/logic.js');
const { DEFAULT_SETTINGS } = require('../js/store.js');

const milestones = DEFAULT_SETTINGS.milestones;
const make = (doneIds, extra = {}) => ({
  addedOn: '2026-12-29',
  lastUpdatedOn: null,
  milestones: milestones.map(({ id }) => ({ id, done: doneIds.includes(id) })),
  problems: [],
  ...extra,
});
const status = (project, today) => projectStatus(project, milestones, today);
const all = ['m1', 'm2', 'm3', 'm4', 'm5'];
const blocker = { text: 'No motor', blocking: true, status: 'open' };

assert.strictEqual(projectProgress(make([]), milestones), 0);
assert.strictEqual(projectProgress(make(['m1', 'm3']), milestones), 50);
assert.strictEqual(projectProgress(make(all), milestones), 100);

// Ready wins over an open blocker, and Blocked wins over At risk.
assert.strictEqual(status(make(all, { problems: [blocker] }), '2027-02-01').name, 'Ready');
assert.deepStrictEqual(status(make([], { problems: [blocker] }), '2027-02-01'), { name: 'Blocked', reasons: ['No motor'] });

// Resolved or non-blocking problems do not block.
const minor = [{ ...blocker, status: 'resolved' }, { ...blocker, blocking: false }];
assert.strictEqual(status(make([], { problems: minor }), '2026-12-29').name, 'On track');

// On the target date is fine; the day after is overdue.
const fresh = { lastUpdatedOn: '2027-01-01' };
assert.strictEqual(status(make([], fresh), '2027-01-01').name, 'On track');
assert.deepStrictEqual(status(make([], fresh), '2027-01-02'),
  { name: 'At risk', reasons: ['Overdue: Idea and scope fixed'] });

// 3 days without an update is fine, 4 is not; a new project counts from the day it was added.
assert.strictEqual(status(make(['m1']), '2027-01-01').name, 'On track');
assert.deepStrictEqual(status(make(['m1']), '2027-01-02'), { name: 'At risk', reasons: ['No update for 4 days'] });
assert.strictEqual(status(make(['m1'], fresh), '2027-01-04').name, 'On track');

for (const url of ['https://github.com/a/b', 'http://example.com', 'HTTPS://example.com']) assert.ok(isWebUrl(url), url);
for (const url of ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,x', 'file:///C:/x', 'github.com/a', '', undefined]) {
  assert.ok(!isWebUrl(url), url);
}

// Dashboard: Blocked first, then At risk, whatever order the projects were added in.
const projects = [
  make(['m1'], { title: 'Quiet', addedOn: '2026-12-20' }),
  make(all, { title: 'Finished' }),
  make([], { title: 'Stuck', problems: [blocker] }),
  make([], { title: 'Fine' }),
];
const summary = dashboardSummary(projects, DEFAULT_SETTINGS, '2026-12-29');
assert.deepStrictEqual(summary.counts, { Blocked: 1, 'At risk': 1, 'On track': 1, Ready: 1 });
assert.strictEqual(summary.average, 28);
assert.strictEqual(summary.daysLeft, 16);
assert.deepStrictEqual(summary.attention.map(({ project, status: { reasons } }) => [project.title, reasons]),
  [['Stuck', ['No motor']], ['Quiet', ['No update for 9 days']]]);
assert.strictEqual(dashboardSummary([], DEFAULT_SETTINGS, '2027-01-20').average, 0);
assert.strictEqual(dashboardSummary([], DEFAULT_SETTINGS, '2027-01-20').daysLeft, 0);

// A typed category is added once, before "Other"; blank stays "Other".
const settings = { categories: ['Hardware', 'Other'] };
assert.strictEqual(addCategory(settings, ' Robotics '), 'Robotics');
assert.strictEqual(addCategory(settings, 'robotics'), 'Robotics');
assert.strictEqual(addCategory(settings, '  '), 'Other');
assert.deepStrictEqual(settings.categories, ['Hardware', 'Robotics', 'Other']);

console.log('logic tests passed');
