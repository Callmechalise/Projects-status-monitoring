const assert = require('node:assert');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

// Runs the page scripts with a fake browser and a fake Firestore that enforces updateTime like the real one.
const online = { text: null, version: 0, beforeWrite: null };
const reply = (status, body) => ({ ok: status === 200, status, json: async () => body });
async function fetch(url, options) {
  if (online.down) throw new Error('offline');
  if (url.includes('securetoken')) return reply(200, { id_token: 'T', refresh_token: 'R', expires_in: '3600' });
  assert.ok(url.includes('/documents/trackers/shared?') || url.endsWith('/documents/trackers/shared'), url);
  const document = () => ({ fields: { data: { stringValue: online.text } }, updateTime: `v${online.version}` });
  if (options.method !== 'PATCH') {
    return online.text === null ? reply(404, { error: { message: 'Not found.', status: 'NOT_FOUND' } }) : reply(200, document());
  }
  online.beforeWrite?.();
  online.beforeWrite = null;
  const expected = online.text === null ? 'exists=false' : `updateTime=v${online.version}`;
  if (!url.endsWith(expected)) return reply(400, { error: { message: 'Changed.', status: 'FAILED_PRECONDITION' } });
  online.text = JSON.parse(options.body).fields.data.stringValue;
  online.version += 1;
  return reply(200, document());
}

const saved = { 'showcase-session': '{"uid":"admin","refreshToken":"R"}' };
const page = vm.createContext({
  fetch, structuredClone, crypto, AbortSignal, URLSearchParams, URL, setTimeout, clearTimeout,
  setInterval() {}, addEventListener() {}, confirm: () => assert.fail('nothing here should ask'),
  document: { getElementById: () => ({ textContent: '', addEventListener() {} }), addEventListener() {} },
  localStorage: {
    getItem: (key) => saved[key] ?? null,
    setItem: (key, value) => { saved[key] = String(value); },
    removeItem: (key) => { delete saved[key]; },
  },
});
const run = (code) => vm.runInContext(code, page);
const load = (name) => run(readFileSync(join(__dirname, '..', 'js', name), 'utf8'));
['store.js', 'logic.js', 'cloud.js'].forEach(load);
run('let state = loadState(); function redraw() {} let backedUp; function autoBackup() { backedUp = JSON.stringify(state); }');
load('sync.js');

const add = (title) => run(`state = structuredClone(state);
  state.projects.push(newProject({ title: '${title}', category: '', description: '', mentor: '', members: [] }, state.settings));
  saveState(state);`);
const titles = () => JSON.parse(online.text).projects.map(({ title }) => title);
const sync = async () => {
  await run('sync()');
  assert.strictEqual(run('syncBox.textContent'), 'Synced');
  assert.strictEqual(run('backedUp'), online.text); // the automatic backup gets the merged data
};

(async () => {
  await run('running'); // the sync that runs when the page opens
  run("syncBox.textContent = ''");
  add('One');
  add('Two');
  await sync();
  assert.deepStrictEqual(titles(), ['One', 'Two']);

  // Another tab stored a project from the phone; this tab still holds its older copy.
  const older = run('JSON.stringify(state)');
  add('Three');
  await sync();
  run(`state = JSON.parse(${JSON.stringify(older)})`);
  await sync();
  assert.deepStrictEqual(titles(), ['One', 'Two', 'Three']);

  // Local data dropped, then a project added before the download: nothing online is deleted.
  run('dropLocalData(); state = loadState();');
  add('Four');
  await sync();
  assert.deepStrictEqual(titles(), ['One', 'Two', 'Three', 'Four']);

  // A second call waits for the running sync and its extra round, so sign-out never warns too early.
  run('sync()');
  add('Late');
  await sync();
  assert.deepStrictEqual(titles(), ['One', 'Two', 'Three', 'Four', 'Late']);

  // The phone saves between this device's read and write: both changes survive.
  add('Five');
  online.beforeWrite = () => {
    const data = JSON.parse(online.text);
    data.projects[0].mentor = 'From phone';
    online.text = JSON.stringify(data);
    online.version += 1;
  };
  await sync();
  assert.deepStrictEqual(titles(), ['One', 'Two', 'Three', 'Four', 'Late', 'Five']);
  assert.strictEqual(JSON.parse(online.text).projects[0].mentor, 'From phone');

  // No connection: the automatic backup still gets this device's data.
  online.down = true;
  add('Offline');
  await run('sync()');
  assert.strictEqual(run('syncBox.textContent'), 'Offline, saved on this device');
  assert.strictEqual(run('backedUp'), run('JSON.stringify(state)'));
  online.down = false;
  await sync();

  // Moving from the old document per account: another person already started an empty shared one, nothing is deleted.
  const before = titles();
  saved['showcase-synced'] = JSON.stringify({ uid: 'admin', text: saved['showcase-tracker'] });
  online.text = run('JSON.stringify({ projects: [], settings: DEFAULT_SETTINGS })');
  online.version += 1;
  await sync();
  assert.deepStrictEqual(titles(), before);

  // Another account on another device sees every project, and its own new one reaches the first account.
  const first = { ...saved };
  const switchTo = (device, uid) => {
    for (const key of Object.keys(saved)) delete saved[key];
    Object.assign(saved, device);
    run(`session = { uid: '${uid}', refreshToken: 'R' }; idToken = null; state = loadState();`);
  };
  switchTo({}, 'b');
  await sync();
  assert.deepStrictEqual(run('state.projects.map(({ title }) => title).join()'), before.join());
  add('From B');
  await sync();
  switchTo(first, 'admin');
  await sync();
  assert.deepStrictEqual(run('state.projects.map(({ title }) => title).join()'), [...before, 'From B'].join());

  // The offline copy must hold every file the page loads.
  const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
  const worker = readFileSync(join(__dirname, '..', 'sw.js'), 'utf8');
  for (const [, file] of html.matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g)) assert.ok(worker.includes(`'${file}'`), file);

  console.log('sync tests passed');
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
