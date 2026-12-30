const assert = require('node:assert');
const { projectProgress, projectStatus, isWebUrl, dashboardSummary, selectProjects, allUpdates, addCategory, mergeData, isBackupDue, callUrl, whatsAppUrl, CSV_COLUMNS, csvProjects, toCsv, projectRows } = require('../js/logic.js');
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

// Project list: search by title or member name, filters combine, and sorting leaves the saved order alone.
const listed = [
  make(['m1'], { title: 'Robot Arm', category: 'Hardware', members: [{ name: 'Asha' }], lastUpdatedOn: '2026-12-30' }),
  make([], { title: 'Quiz App', category: 'Software', members: [{ name: 'Ravi' }, { name: 'Robin' }], problems: [blocker] }),
  make(['m1', 'm2'], { title: 'Solar Car', category: 'Hardware', members: [{ name: 'Mina' }], lastUpdatedOn: '2026-12-31' }),
];
const select = (choice) => selectProjects(listed, { search: '', status: '', category: '', sort: '', ...choice }, milestones, '2026-12-31')
  .map(({ title }) => title);
assert.deepStrictEqual(select({}), ['Robot Arm', 'Quiz App', 'Solar Car']);
assert.deepStrictEqual(select({ search: ' ROB ' }), ['Robot Arm', 'Quiz App']);
assert.deepStrictEqual(select({ search: 'nobody' }), []);
assert.deepStrictEqual(select({ status: 'Blocked' }), ['Quiz App']);
assert.deepStrictEqual(select({ category: 'Hardware', search: 'mina' }), ['Solar Car']);
assert.deepStrictEqual(select({ sort: 'progress-low' }), ['Quiz App', 'Robot Arm', 'Solar Car']);
assert.deepStrictEqual(select({ sort: 'progress-high' }), ['Solar Car', 'Robot Arm', 'Quiz App']);
assert.deepStrictEqual(select({ sort: 'update-old' }), ['Quiz App', 'Robot Arm', 'Solar Car']); // never updated: uses addedOn
assert.deepStrictEqual(select({ sort: 'update-new' }), ['Solar Car', 'Robot Arm', 'Quiz App']);
assert.deepStrictEqual(select({}), ['Robot Arm', 'Quiz App', 'Solar Car']);

// The same project changed on two devices: everyone's notes, links, problems and ticks are kept without asking.
const base = { id: 'p', title: 'P', mentor: '', lastUpdatedOn: null, milestones: [{ id: 'm1', done: false }, { id: 'm2', done: false }],
  problems: [{ id: 'x', status: 'open' }], links: [{ label: 'old' }], updates: [{ note: 'first' }] };
const never = () => assert.fail('nothing here should ask');
const both = (here, there, answer = never, start = base) =>
  mergeData({ projects: start ? [start] : [], settings: DEFAULT_SETTINGS }, { projects: [{ ...base, ...here }], settings: DEFAULT_SETTINGS },
    { projects: [{ ...base, ...there }], settings: DEFAULT_SETTINGS }, answer).projects[0];
assert.deepStrictEqual(both(
  { updates: [{ note: 'first' }, { note: 'mine' }], links: [], problems: [{ id: 'x', status: 'resolved' }], mentor: 'M',
    milestones: [{ id: 'm1', done: true }, { id: 'm2', done: false }], lastUpdatedOn: '2026-12-31' },
  { updates: [{ note: 'first' }, { note: 'theirs' }], links: [{ label: 'old' }, { label: 'new' }], problems: [{ id: 'x', status: 'open' }, { id: 'y', status: 'open' }],
    title: 'New title', milestones: [{ id: 'm1', done: false }, { id: 'm2', done: true }], lastUpdatedOn: '2026-12-30' }),
{ id: 'p', title: 'New title', mentor: 'M', lastUpdatedOn: '2026-12-31', milestones: [{ id: 'm1', done: true }, { id: 'm2', done: true }],
  problems: [{ id: 'x', status: 'resolved' }, { id: 'y', status: 'open' }], links: [{ label: 'new' }],
  updates: [{ note: 'first' }, { note: 'theirs' }, { note: 'mine' }] });
// Never synced before: shared notes are not doubled.
assert.deepStrictEqual(both({ updates: [{ note: 'first' }, { note: 'mine' }] }, {}, never, null).updates, [{ note: 'first' }, { note: 'mine' }]);
// Both changed the same details: asks once, and the notes are still combined.
let questions = 0;
const clash = both({ title: 'A', mentor: 'A', updates: [{ note: 'first' }, { note: 'mine' }] },
  { title: 'B', mentor: 'B', updates: [{ note: 'first' }, { note: 'theirs' }] }, () => { questions += 1; return true; });
assert.deepStrictEqual([clash.title, clash.mentor, clash.updates.length, questions], ['A', 'A', 3, 1]);

// Updates screen: newest first across projects, and the later note first on the same day.
const noted = (...updates) => ({ problems: [], updates: updates.map(([date, note]) => ({ date, note })) });
const notes = [noted(['2026-12-29', 'a'], ['2026-12-31', 'b'], ['2026-12-31', 'c']), noted(), noted(['2026-12-30', 'd'])];
assert.deepStrictEqual(allUpdates(notes).map(({ note }) => note), ['c', 'b', 'd', 'a']);
assert.strictEqual(allUpdates(notes)[2].project, notes[2]);
notes[2].problems = [{ text: 'p', createdOn: '2026-12-30' }, { text: 'q', createdOn: '2027-01-01' }];
assert.deepStrictEqual(allUpdates(notes).map(({ note }) => note), ['q', 'c', 'b', 'p', 'd', 'a']);
assert.strictEqual(allUpdates(notes)[0].problem, notes[2].problems[1]);
// Same day: the time decides across projects and kinds; entries without one come last.
const timed = (time, note) => ({ date: '2026-12-31', at: `2026-12-31T${time}:00.000Z`, note });
assert.deepStrictEqual(allUpdates([
  { problems: [{ text: 'problem', createdOn: '2026-12-31', at: '2026-12-31T09:00:00.000Z' }], updates: [{ date: '2026-12-31', note: 'no time' }, timed('08:00', 'early')] },
  { problems: [], updates: [timed('10:00', 'late')] },
]).map(({ note }) => note), ['late', 'problem', 'early', 'no time']);

// Sync: each side's changes survive; only a project changed on both sides asks.
const data = (list, extra = {}) => ({ projects: list, settings: { ...DEFAULT_SETTINGS, ...extra } });
const item = (id, note) => ({ id, title: id, note });
const asked = [];
const merge = (synced, mine, theirs, answer) =>
  mergeData(synced, mine, theirs, (title) => { asked.push(title); return answer; }).projects;
const before = data([item('a', 1), item('b', 1), item('c', 1), item('d', 1)]);
assert.deepStrictEqual(
  merge(before, data([item('a', 2), item('b', 1), item('d', 1), item('new here', 1)]),
    data([item('a', 1), item('b', 3), item('c', 1), item('new there', 1)])),
  [item('a', 2), item('b', 3), item('new there', 1), item('new here', 1)]); // c deleted here, d deleted there
assert.deepStrictEqual(asked, []);
const one = (note) => data([item('a', note)]);
assert.deepStrictEqual(merge(one(1), one(2), one(3), true), [item('a', 2)]);
assert.deepStrictEqual(merge(one(1), one(2), one(3), false), [item('a', 3)]);
assert.deepStrictEqual(merge(one(1), one(2), data([]), true), [item('a', 2)]); // edited here, deleted there
assert.deepStrictEqual(asked, ['a', 'a', 'a']);
assert.deepStrictEqual(merge(data([]), one(1), data([item('b', 1)])), [item('b', 1), item('a', 1)]); // first sign-in
assert.deepStrictEqual(
  mergeData(data([]), data([], { categories: ['Robotics', 'Other'] }), data([], { categories: ['Art', 'Other'] })).settings.categories,
  ['Art', 'Robotics', 'Other']);

// Automatic backup: off by default, once a day, and never an empty file.
assert.strictEqual(isBackupDue(null, listed, '2026-12-31'), false);
assert.strictEqual(isBackupDue('', listed, '2026-12-31'), true);
assert.strictEqual(isBackupDue('2026-12-30', listed, '2026-12-31'), true);
assert.strictEqual(isBackupDue('2026-12-31', listed, '2026-12-31'), false);
assert.strictEqual(isBackupDue('', [], '2026-12-31'), false);

// Call links: spaces and dashes go, and two numbers in one field are not joined together.
assert.strictEqual(callUrl('+00 00000-00001'), 'tel:+000000000001');
assert.strictEqual(callUrl('(000) 0001'), 'tel:0000001');
assert.strictEqual(callUrl('0000000001 / 0000000002'), 'tel:0000000001');
assert.strictEqual(callUrl('ask mentor'), null);
assert.strictEqual(callUrl('after 5pm 9800000001'), 'tel:9800000001');
assert.strictEqual(callUrl('9800000001 9800000002'), 'tel:9800000001');
assert.strictEqual(callUrl('+977 9800000001-9800000002'), 'tel:+9779800000001');
assert.strictEqual(callUrl(''), null);

// WhatsApp links: a Nepali mobile gets 977 once, other numbers need their own country code.
for (const phone of ['9800000001', '980-0000001', '+977 9800000001', '009779800000001', '9779800000001', '9800000001 / 9800000002']) {
  assert.strictEqual(whatsAppUrl(phone), 'https://wa.me/9779800000001', phone);
}
assert.strictEqual(whatsAppUrl('+1 202 555 0100'), 'https://wa.me/12025550100');
for (const phone of ['', 'ask mentor', '01-4000000', '98000', '+12']) assert.strictEqual(whatsAppUrl(phone), null, phone);

// CSV import: quotes, commas, line breaks and Windows line ends; any bad row refuses the file.
const heading = 'Title,Category,Leader,Leader phone,Member 2,Member 2 phone\r\n';
assert.deepStrictEqual(csvProjects(`\uFEFF${heading}"Arm, ""big""\none",Robotics,Asha,+977 9800000001,Ravi,\r\n,,,,,\r\n Car ,,Mina,,,\r\n`), [
  { title: 'Arm, "big"\none', category: 'Robotics', description: '', mentor: '', members: [
    { name: 'Asha', role: '', phone: '+977 9800000001', isLeader: true }, { name: 'Ravi', role: '', phone: '', isLeader: false }] },
  { title: 'Car', category: '', description: '', mentor: '', members: [{ name: 'Mina', role: '', phone: '', isLeader: true }] },
]);
for (const [text, message] of [
  ['', /no "Title"/], ['Title;Leader\nA;B', /no "Title"/], [heading, /no projects/],
  [`${heading}Good,,Asha,,,\n,,Ravi,,,`, /Row 3: the title/], [`${heading}Good,,,,,`, /Row 2: the leader/],
  [`${heading}Good,,Asha,9.7798E+12,,`, /shortened the phone/], [`${heading}Good,,Asha,,,9800000001`, /"Member 2" is empty/],
  [`${heading}Good,,Asha,,,,extra`, /more cells/], [`${heading}"Good,,Asha`, /quotation marks/], [`${heading}\uFFFD,,Asha,,,`, /UTF-8/],
]) assert.throws(() => csvProjects(text), message, text);
assert.throws(() => csvProjects(toCsv([CSV_COLUMNS])), /no projects/); // the template's headings are accepted

// CSV export: quotes are safe, formulas do not run, phone numbers stay as typed.
assert.strictEqual(toCsv([['a "b", c', '=1+1', '+977 98-1', '-x', null, 0]]), '\uFEFF"a ""b"", c","\'=1+1","+977 98-1","\'-x","","0"\r\n');
const exported = projectRows([make(['m1'], { title: 'T', category: 'C', mentor: 'M', lastUpdatedOn: '2026-12-31', problems: [blocker],
  members: [{ name: 'Ravi' }, { name: 'Asha', phone: '1', isLeader: true }] })], milestones, '2026-12-31');
assert.deepStrictEqual(exported[1], ['T', 'Blocked', 10, 'C', 'Asha', '1', 'Ravi', 'M', 'No motor', '2026-12-31']);
assert.strictEqual(exported[0].length, exported[1].length);

console.log('logic tests passed');
