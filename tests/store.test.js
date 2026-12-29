const assert = require('node:assert');

const saved = {};
globalThis.localStorage = {
  getItem: (key) => saved[key] ?? null,
  setItem: (key, value) => { saved[key] = String(value); },
};
const { STORAGE_KEY, DEFAULT_SETTINGS, parseData, loadState, saveState, newProject } = require('../js/store.js');

// First run gives defaults, and weights total 100.
let state = loadState();
assert.deepStrictEqual(state, { projects: [], settings: DEFAULT_SETTINGS });
assert.strictEqual(DEFAULT_SETTINGS.milestones.reduce((sum, m) => sum + m.weight, 0), 100);

// Saved data comes back, and editing it never alters the defaults.
const details = { title: 'Sample', category: '', description: '', mentor: '', members: [{ name: 'A', role: '', phone: '', isLeader: true }] };
state.projects.push(newProject(details, state.settings));
state.settings.milestones[0].name = 'Changed';
saveState(state);
assert.deepStrictEqual(loadState(), state);
assert.strictEqual(DEFAULT_SETTINGS.milestones[0].name, 'Idea and scope fixed');

// Damaged data is never saved over good data.
const kept = saved[STORAGE_KEY];
assert.throws(() => saveState({ ...state, projects: [{ title: 'No fields' }] }));
assert.strictEqual(saved[STORAGE_KEY], kept);

// Older data without a setting still loads.
saved[STORAGE_KEY] = '{"projects":[],"settings":{"festDate":"2027-01-15"}}';
assert.strictEqual(loadState().settings.festDate, '2027-01-15');
assert.strictEqual(loadState().settings.milestones.length, 5);

// Unreadable data throws and is left in place.
for (const bad of ['{broken', 'null', '{}']) {
  saved[STORAGE_KEY] = bad;
  assert.throws(loadState);
  assert.strictEqual(saved[STORAGE_KEY], bad);
}

// A new project keeps its details and starts with every milestone open.
const project = newProject({ title: 'Sample' }, DEFAULT_SETTINGS);
assert.strictEqual(project.title, 'Sample');
assert.match(project.addedOn, /^\d{4}-\d{2}-\d{2}$/);
assert.deepStrictEqual(project.milestones.map((m) => [m.id, m.done]),
  [['m1', false], ['m2', false], ['m3', false], ['m4', false], ['m5', false]]);

// A backup comes back exactly; every kind of damage is refused.
const good = { projects: [newProject(details, DEFAULT_SETTINGS)], settings: DEFAULT_SETTINGS };
good.projects[0].problems.push({ id: 'x', text: 'Stuck', type: 'team', blocking: true, status: 'open', createdOn: '2026-12-29', resolvedOn: null });
good.projects[0].links.push({ label: 'Code', url: 'https://example.com' });
good.projects[0].updates.push({ date: '2026-12-29', note: 'Started' });
assert.deepStrictEqual(parseData(JSON.stringify(good)), good);
const damage = [
  (d) => { delete d.projects; },
  (d) => { d.projects[0] = null; },
  (d) => { d.projects[0].id = 'a/b'; },
  (d) => { d.projects[0].title = ' '; },
  (d) => { d.projects[0].title = 5; },
  (d) => { d.projects[0].addedOn = 'yesterday'; },
  (d) => { d.projects[0].members = {}; },
  (d) => { d.projects[0].members[0] = null; },
  (d) => { d.projects[0].milestones.pop(); },
  (d) => { d.projects[0].milestones[0].done = 'yes'; },
  (d) => { d.projects[0].problems[0].status = 'maybe'; },
  (d) => { delete d.projects[0].links[0].url; },
  (d) => { d.projects[0].updates[0].date = null; },
  (d) => { d.projects.push(d.projects[0]); },
  (d) => { d.settings.milestones[0].weight = 11; },
  (d) => { d.settings.milestones = []; },
  (d) => { d.settings.categories = [null]; },
  (d) => { d.settings.festDate = '14 Jan'; },
];
for (const change of damage) {
  const bad = structuredClone(good);
  change(bad);
  assert.throws(() => parseData(JSON.stringify(bad)), Error, String(change));
}

console.log('store tests passed');
