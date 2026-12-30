// Drives every screen in a hidden Brave or Chrome with made-up data and a stand-in for Google's servers.
// Run by hand: node tests/browser.js (set BROWSER to the browser's path if Brave is not installed).
// Add a folder to save screenshots there: node tests/browser.js C:/some/folder
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const BROWSER = process.env.BROWSER ?? 'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe';
const ROOT = path.join(__dirname, '..');
const TEMP = fs.mkdtempSync(path.join(os.tmpdir(), 'showcase-test-'));
const DOWNLOADS = path.join(TEMP, 'downloads');
const SHOTS = process.argv[2];
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const listen = (server, port = 0) => new Promise((resolve) => { server.listen(port, '127.0.0.1', () => resolve(server.address().port)); });
const stop = (server) => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); });

// Enforces passwords, allowed accounts and updateTime like the real servers.
const online = { text: null, version: 0 };
function answerGoogle(url, method, body, authorization = '') {
  if (url.includes('signInWithPassword')) {
    const { email, password } = JSON.parse(body);
    if (password !== 'right') return [400, { error: { message: 'INVALID_LOGIN_CREDENTIALS' } }];
    return [200, { idToken: email, refreshToken: email, expiresIn: '3600', localId: email }];
  }
  if (url.includes('securetoken')) {
    const token = new URLSearchParams(body).get('refresh_token');
    return [200, { id_token: token, refresh_token: token, expires_in: '3600' }];
  }
  if (authorization.includes('stranger')) return [403, { error: { message: 'Missing permissions.', status: 'PERMISSION_DENIED' } }];
  if (method === 'PATCH') {
    const expected = online.text === null ? 'exists=false' : `updateTime=v${online.version}`;
    if (!url.endsWith(expected)) return [400, { error: { message: 'Changed.', status: 'FAILED_PRECONDITION' } }];
    online.text = JSON.parse(body).fields.data.stringValue;
    online.version += 1;
  }
  if (online.text === null) return [404, { error: { message: 'Not found.', status: 'NOT_FOUND' } }];
  return [200, { fields: { data: { stringValue: online.text } }, updateTime: `v${online.version}` }];
}
const google = http.createServer(async (request, response) => {
  let body = '';
  for await (const part of request) body += part;
  const [status, reply] = request.method === 'OPTIONS' ? [200, {}]
    : answerGoogle(decodeURIComponent(request.url), request.method, body, request.headers.authorization);
  response.writeHead(status, { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' });
  response.end(JSON.stringify(reply));
});
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const site = http.createServer((request, response) => {
  const name = request.url === '/' ? 'index.html' : request.url;
  const file = path.join(ROOT, name);
  if (!fs.existsSync(file)) return response.writeHead(404).end();
  return response.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'text/plain' }).end(fs.readFileSync(file));
});

let failed = 0;
async function test(name, run) {
  try {
    await run();
    console.log(`pass  ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL  ${name}\n      ${error.stack.slice(0, 900)}`);
  }
}

async function connect() {
  const portFile = path.join(TEMP, 'profile', 'DevToolsActivePort');
  for (let i = 0; i < 100 && !fs.existsSync(portFile); i += 1) await wait(200);
  const [port, address] = fs.readFileSync(portFile, 'utf8').split('\n');
  const socket = new WebSocket(`ws://127.0.0.1:${port}${address}`);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  const waiting = new Map();
  const listeners = new Map();
  let last = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (!message.id) {
      listeners.get(message.sessionId)?.(message);
      return;
    }
    const { resolve, reject } = waiting.get(message.id);
    waiting.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  };
  const send = (method, params = {}, sessionId = undefined) => new Promise((resolve, reject) => {
    last += 1;
    waiting.set(last, { resolve, reject });
    socket.send(JSON.stringify({ id: last, method, params, sessionId }));
  });
  return { send, listeners };
}

// A separate device: its own saved data and sign-in.
async function openDevice({ send, listeners }, url, googlePort) {
  const { browserContextId } = await send('Target.createBrowserContext');
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const device = { errors: [], questions: [], accept: true };
  const tell = (method, params) => send(method, params, sessionId);
  listeners.set(sessionId, ({ method, params }) => {
    if (method === 'Runtime.exceptionThrown') device.errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
    if (method === 'Page.javascriptDialogOpening') {
      device.questions.push(params.message);
      tell('Page.handleJavaScriptDialog', { accept: device.accept });
    }
  });
  const run = async (expression) => {
    const { result, exceptionDetails } = await tell('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (exceptionDetails) throw new Error(`${expression}\n${exceptionDetails.exception?.description}`);
    return result.value;
  };
  const until = async (expression) => {
    let last;
    for (let i = 0; i < 80; i += 1) {
      last = await run(expression).catch((error) => { last = error.message; });
      if (last) return;
      await wait(80);
    }
    throw new Error(`Never became true: ${expression}`);
  };
  Object.assign(device, {
    tell, run, until, browserContextId,
    open: async () => {
      await tell('Page.navigate', { url });
      await until("typeof syncBox !== 'undefined' && document.readyState === 'complete'");
    },
    go: async (hash) => { await run(`location.hash = '${hash}'`); await wait(120); },
    type: (selector, value) => run(`(() => {
      const field = document.querySelector(${JSON.stringify(selector)});
      field.value = ${JSON.stringify(value)};
      for (const name of ['input', 'change']) field.dispatchEvent(new Event(name, { bubbles: true }));
    })()`),
    click: async (selector) => { await run(`document.querySelector(${JSON.stringify(selector)}).click()`); await wait(100); },
    press: async (text) => {
      await run(`[...document.querySelectorAll('button, a')].find((node) => node.textContent === ${JSON.stringify(text)}).click()`);
      await wait(100);
    },
    list: (selector) => run(`[...document.querySelectorAll(${JSON.stringify(selector)})].map((node) => node.textContent)`),
    text: () => run('app.innerText'),
    error: () => run("errorBox.hidden ? '' : errorBox.textContent"),
    sync: async () => { await run('sync()'); await until("syncBox.textContent === 'Synced'"); },
    signIn: async (email, password = 'right') => {
      await device.type('[name=email]', email);
      await device.type('[name=password]', password);
      await device.press('Sign in');
    },
    upload: async (file) => {
      const { result } = await tell('Runtime.evaluate', { expression: `document.querySelector('input[accept*="${path.extname(file)}"]')` });
      await tell('DOM.setFileInputFiles', { objectId: result.objectId, files: [file] });
      await wait(400);
    },
    size: (width) => tell('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: width < 500 }),
    shot: async (name) => {
      if (SHOTS) fs.writeFileSync(path.join(SHOTS, `${name}.png`), Buffer.from((await tell('Page.captureScreenshot')).data, 'base64'));
    },
  });
  await tell('Page.enable');
  await tell('Runtime.enable');
  await tell('Page.addScriptToEvaluateOnNewDocument', { source: `{
    const real = window.fetch;
    window.fetch = (url, options) => real(String(url).includes('googleapis.com') ? 'http://127.0.0.1:${googlePort}/' + encodeURIComponent(url) : url, options);
  }` });
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DOWNLOADS, browserContextId });
  await device.open();
  return device;
}

async function takeDownload(extension) {
  for (let i = 0; i < 50; i += 1) {
    const name = fs.readdirSync(DOWNLOADS).find((file) => file.endsWith(extension));
    if (name) {
      const kept = path.join(TEMP, name);
      fs.renameSync(path.join(DOWNLOADS, name), kept);
      return kept;
    }
    await wait(100);
  }
  throw new Error(`No ${extension} file was downloaded.`);
}

async function runTests(browser, sitePort, googlePort) {
  const address = `http://127.0.0.1:${sitePort}/`;
  const a = await openDevice(browser, address, googlePort);
  const projects = () => a.run('loadState().projects');
  const titles = () => a.list('td[data-label=Title]');

  await test('F24 nothing shows before sign-in, and a wrong password is refused', async () => {
    await a.go('#/projects');
    assert.match(await a.text(), /Sign in/);
    await a.signIn('a@example.test', 'wrong');
    await a.until('!errorBox.hidden');
    assert.match(await a.error(), /Wrong email or password/);
    await a.signIn('a@example.test');
    await a.until('session !== null');
    await a.sync();
  });

  await test('F19 milestone names, weights and dates can be changed; weights must total 100', async () => {
    await a.go('#/settings');
    await a.type('.milestone-edit [name=weight]', '15');
    await a.press('Save milestones');
    assert.match(await a.error(), /must total 100. They total 105/);
    await a.run('render()');
    assert.strictEqual(await a.run("document.querySelector('.milestone-edit [name=weight]').value"), '15'); // a redraw keeps typing
    await a.type('.milestone-edit:nth-child(2) [name=weight]', '10');
    await a.type('.milestone-edit [name=name]', 'Idea agreed');
    // Far dates, so the statuses below do not depend on the day this runs.
    for (let i = 1; i <= 5; i += 1) await a.type(`.milestone-edit:nth-child(${i}) [name=targetDate]`, '2099-01-01');
    await a.press('Save milestones');
    assert.strictEqual(await a.run("document.getElementById('milestone-note').textContent"), 'Saved.');
    assert.deepStrictEqual(await a.run('loadState().settings.milestones[0]'), { id: 'm1', name: 'Idea agreed', weight: 15, targetDate: '2099-01-01' });
  });

  await test('F01 F02 add: title and leader required, team saved, new category kept', async () => {
    await a.go('#/new');
    await a.type('[name=title]', '   ');
    await a.type('.member .name', 'Asha');
    await a.press('Save project');
    assert.strictEqual(await a.run('location.hash'), '#/new');
    await a.type('[name=title]', '<img src=x onerror="window.hacked = 1">');
    await a.run("document.querySelector('[name=leader]').checked = false");
    await a.press('Save project');
    assert.strictEqual(await a.run('location.hash'), '#/new');
    await a.click('[name=leader]');
    await a.type('.member .phone', '9800000001');
    await a.press('Add member');
    await a.type('.member:nth-child(2) .name', 'Ravi');
    await a.type('.member:nth-child(2) .phone', '9800000002');
    await a.type('[name=category]', 'Other');
    await a.type('[name=newCategory]', 'Robotics');
    await a.type('[name=mentor]', 'Mentor');
    await a.press('Save project');
    await a.until("location.hash === '#/projects'");
    const [project] = await projects();
    assert.deepStrictEqual(project.members.map(({ name, isLeader }) => [name, isLeader]), [['Asha', true], ['Ravi', false]]);
    assert.strictEqual(project.category, 'Robotics');
    assert.ok((await a.run('state.settings.categories')).includes('Robotics'));
    assert.strictEqual(await a.run('window.hacked'), undefined);
  });
  const id = await a.run('state.projects[0].id');

  await test('F01 edit keeps other data; delete asks first', async () => {
    await a.go(`#/edit/${id}`);
    await a.type('[name=title]', 'Robot');
    await a.press('Save project');
    await a.go('#/new');
    await a.type('[name=title]', 'Temporary');
    await a.type('.member .name', 'Tara');
    await a.press('Save project');
    await a.until('state.projects.length === 2');
    a.accept = false;
    await a.click('[aria-label="Delete Temporary"]');
    assert.strictEqual((await projects()).length, 2);
    a.accept = true;
    await a.click('[aria-label="Delete Temporary"]');
    assert.deepStrictEqual((await projects()).map(({ title, mentor }) => [title, mentor]), [['Robot', 'Mentor']]);
  });

  await test('F03 F04 ticking dates a milestone and moves progress; Done opens the list', async () => {
    await a.go(`#/project/${id}`);
    await a.click('#m3');
    assert.match(await a.text(), /40%/);
    assert.strictEqual(await a.run('state.projects[0].milestones[2].doneOn === today()'), true);
    await a.click('#m3');
    assert.strictEqual(await a.run('state.projects[0].milestones[2].doneOn'), null);
    await a.click('#m1');
    await a.press('Done');
    assert.strictEqual(await a.run('location.hash'), '#/projects');
    assert.match(await a.text(), /15%/);
  });

  await test('F06 updates: blank refused, newest first, plain text', async () => {
    await a.go(`#/project/${id}`);
    await a.type('[name=note]', '  ');
    await a.press('Add update');
    assert.match(await a.error(), /Fill in every field/);
    for (const note of ['first', '<b>second</b>']) {
      await a.type('[name=note]', note);
      await a.press('Add update');
    }
    assert.deepStrictEqual(await a.list('.log .multiline'), ['<b>second</b>', 'first']);
    assert.match(await a.text(), /Last updated/);
  });

  await test('F05 F07 a blocking problem blocks the project until resolved', async () => {
    await a.type('[name=text]', 'No motor');
    await a.click('[name=blocking]');
    await a.press('Add problem');
    assert.strictEqual((await a.list('.badge'))[0], 'Blocked');
    await a.press('Resolve');
    assert.strictEqual((await a.list('.badge'))[0], 'On track');
  });

  await test('F08 links: only web addresses, opened in a new tab, removable', async () => {
    await a.type('[name=label]', 'Code');
    await a.type('[name=url]', 'javascript:alert(1)');
    await a.press('Add link');
    assert.strictEqual(await a.run('state.projects[0].links.length'), 0);
    await a.type('[name=url]', 'https://example.com/x');
    await a.press('Add link');
    assert.strictEqual(await a.run(`document.querySelector('main a[href="https://example.com/x"]').target`), '_blank');
    await a.press('Remove');
    assert.strictEqual(await a.run('state.projects[0].links.length'), 0);
  });

  await test('F18 call and WhatsApp links for the leader in the list and every member on the project page', async () => {
    const links = () => a.run("[...document.querySelectorAll('main .phone a')].map((link) => link.href)");
    const ravi = ['tel:9800000002', 'https://wa.me/9779800000002'];
    const asha = ['tel:9800000001', 'https://wa.me/9779800000001'];
    assert.deepStrictEqual(await links(), [...asha, ...ravi]);
    await a.go('#/projects');
    assert.deepStrictEqual(await links(), asha);
  });

  await test('F17 CSV import: template, bad file refused, cancel, add, repeat adds nothing', async () => {
    await a.go('#/settings');
    await a.press('Download empty template');
    const heading = fs.readFileSync(await takeDownload('.csv'), 'utf8');
    const file = path.join(TEMP, 'import.csv');
    const row = (...cells) => `${cells.join(',')}\r\n`;
    fs.writeFileSync(file, heading + row('Quiet', 'science', '', '', 'Quinn') + row('', '', '', '', 'Nobody'));
    await a.upload(file);
    assert.match(await a.error(), /Nothing was added.*Row 3: the title is empty/);
    fs.writeFileSync(file, heading + row('Quiet', 'science', '"a, b"', '', 'Quinn', '+977 9800000003', 'Quill')
      + row('Stuck', 'Science', '', '', 'Sam') + row('Finished', '', '', '', 'Fay') + row('robot', '', '', '', 'Copy'));
    a.accept = false;
    await a.upload(file);
    assert.match(a.questions.at(-1), /Add 3 projects.*1 with a title already/);
    assert.strictEqual((await projects()).length, 1);
    a.accept = true;
    await a.upload(file);
    await a.until('state.projects.length === 4');
    const quiet = (await projects())[1];
    assert.deepStrictEqual([quiet.title, quiet.category, quiet.description, quiet.members.length], ['Quiet', 'Science', 'a, b', 2]);
    await a.go('#/settings');
    await a.upload(file);
    assert.match(await a.error(), /already in the project list/);
  });

  await test('F05 F09 F10 dashboard numbers, and what needs attention in order', async () => {
    await a.run(`commit(({ projects: [, quiet, stuck, finished] }) => {
      quiet.addedOn = '2026-12-01';
      stuck.problems.push({ id: 'p', text: 'Broken', type: 'other', blocking: true, status: 'open', createdOn: today(), resolvedOn: null });
      for (const milestone of finished.milestones) Object.assign(milestone, { done: true, doneOn: today() });
    })`);
    await a.go('#/');
    assert.deepStrictEqual(await a.list('.log a'), ['Stuck', 'Quiet']);
    assert.match(await a.text(), /Broken[\s\S]*No update for \d+ days/);
    const boxes = await a.list('.boxes section');
    assert.deepStrictEqual(boxes.slice(1), ['Projects4', 'Average progress29%', 'Blocked1', 'At risk1', 'On track1', 'Ready1']);
  });

  await test('F15 F16 search, filters and sorting', async () => {
    await a.go('#/projects');
    const choose = (name, value) => a.type(`#list-controls [name=${name}]`, value);
    for (const [name, value, expected] of [
      ['search', 'ravi', ['Robot']], ['status', 'Blocked', ['Stuck']], ['category', 'Science', ['Quiet', 'Stuck']],
      ['sort', 'progress-high', ['Finished', 'Robot', 'Quiet', 'Stuck']], ['sort', 'progress-low', ['Quiet', 'Stuck', 'Robot', 'Finished']],
    ]) {
      await choose(name, value);
      assert.deepStrictEqual(await titles(), expected);
      await choose(name, '');
    }
    await choose('sort', 'update-old');
    assert.strictEqual((await titles())[0], 'Quiet');
    await choose('sort', '');
    await choose('search', 'rob');
    await a.go('#/');
    await a.go('#/projects');
    assert.deepStrictEqual(await titles(), ['Robot']);
    await choose('search', '');
  });

  await test('F06 Updates screen: yellow updates, red problems, nothing to edit', async () => {
    await a.go('#/updates');
    const badges = await a.run("[...document.querySelectorAll('.badge')].map((node) => node.textContent + getComputedStyle(node).backgroundColor)");
    assert.deepStrictEqual([...new Set(badges)].sort(), ['Problemrgb(179, 38, 30)', 'Updatergb(255, 197, 61)']);
    assert.strictEqual(await a.run("app.querySelectorAll('form, input, button').length"), 0);
    const [first, second] = await a.run('state.projects.slice(0, 2).map((project) => project.id)');
    for (const [project, note] of [[second, 'one'], [first, 'two'], [second, 'three']]) {
      await a.go(`#/project/${project}`);
      await a.type('[name=note]', note);
      await a.press('Add update');
    }
    await a.go('#/updates');
    assert.deepStrictEqual((await a.list('.log .multiline')).slice(0, 3), ['three', 'two', 'one']);
  });

  await test('F22 CSV export holds every project', async () => {
    await a.go('#/settings');
    await a.press('Download project list');
    const text = fs.readFileSync(await takeDownload('.csv'), 'utf8');
    assert.strictEqual(text.trim().split('\r\n').length, 5);
    assert.match(text, /"Robot","On track","15","Robotics","Asha","9800000001","Ravi"/);
  });

  await test('F23 dark mode is remembered and readable', async () => {
    const colours = () => a.run('[getComputedStyle(document.body).color, getComputedStyle(document.body).backgroundColor]');
    const light = await colours();
    await a.click('#dark-mode');
    await a.open();
    assert.deepStrictEqual(await colours(), ['rgb(232, 235, 240)', 'rgb(16, 21, 28)']);
    await a.size(1366);
    for (const [hash, name] of [['#/', 'dashboard'], ['#/projects', 'projects'], [`#/project/${id}`, 'project'], ['#/settings', 'settings']]) {
      await a.go(hash);
      await a.shot(`dark-${name}`);
    }
    await a.click('#dark-mode');
    assert.deepStrictEqual(await colours(), light);
  });

  await test('F11 F14 no sideways scrolling on any screen; cards up to 1024 px, table above', async () => {
    await a.run(`commit(({ projects: [first] }) => { first.description = 'x'.repeat(300); first.updates.push({ date: today(), note: 'y'.repeat(300) }); })`);
    const wide = [];
    for (const width of [360, 768, 1024, 1025, 1366, 1920]) {
      await a.size(width);
      for (const hash of ['#/', '#/projects', `#/project/${id}`, '#/updates', '#/new', `#/edit/${id}`, '#/settings', '#/report']) {
        await a.go(hash);
        if (await a.run('document.documentElement.scrollWidth > innerWidth')) wide.push(`${hash} at ${width}`);
        if (width === 360) await a.shot(`360${hash.replace(/\W+/g, '-').slice(0, 10)}`);
        if (hash === '#/projects') {
          assert.strictEqual(await a.run("getComputedStyle(document.querySelector('tbody tr')).display"), width <= 1024 ? 'block' : 'table-row');
        }
      }
    }
    assert.deepStrictEqual(wide, []);
    await a.size(1366);
  });

  await test('F13 backup restores exactly; damaged files and cancelling change nothing', async () => {
    await a.go('#/settings');
    const before = await a.run('JSON.stringify(state)');
    await a.press('Download backup');
    const backup = await takeDownload('.json');
    assert.strictEqual(JSON.stringify(JSON.parse(fs.readFileSync(backup, 'utf8'))), before);
    const damaged = path.join(TEMP, 'damaged.json');
    for (const text of ['{oops', '[]', '{"projects":[{"title":"x"}]}']) {
      fs.writeFileSync(damaged, text);
      await a.upload(damaged);
      assert.match(await a.error(), /Not restored/);
    }
    assert.strictEqual(await a.run('JSON.stringify(state)'), before);
    await a.run('commit((next) => { next.projects.pop(); })');
    a.accept = false;
    await a.upload(backup);
    assert.strictEqual((await projects()).length, 3);
    a.accept = true;
    await a.upload(backup);
    await a.until('state.projects.length === 4');
    assert.strictEqual(await a.run('JSON.stringify(state)'), before);
    await a.sync();
  });

  await test('F20 automatic backup: off at first, once a day, off again', async () => {
    const reopen = async () => {
      await a.open();
      await a.sync();
      await wait(400);
      return fs.readdirSync(DOWNLOADS).length;
    };
    assert.strictEqual(await reopen(), 0);
    await a.go('#/settings');
    await a.click('#auto-backup');
    await takeDownload('.json');
    assert.strictEqual(await reopen(), 0);
    await a.run("localStorage.setItem('showcase-auto-backup', '2026-12-01')");
    assert.strictEqual(await reopen(), 1);
    await takeDownload('.json');
    await a.go('#/settings');
    await a.click('#auto-backup');
    assert.strictEqual(await reopen(), 0);
  });

  await test('F12 F13 data survives reopening, and unreadable data can be replaced from online', async () => {
    assert.strictEqual((await projects()).length, 4);
    await a.run("localStorage.setItem('showcase-tracker', '{broken')");
    await a.open();
    assert.match(await a.error(), /could not be read/);
    assert.strictEqual(await a.run("localStorage.getItem('showcase-tracker')"), '{broken');
    await a.press('Use the online data');
    await a.until('state?.projects.length === 4');
  });

  const b = await openDevice(browser, address, googlePort);
  await test('F24 a second account shares the list; one not allowed sees nothing', async () => {
    await b.signIn('b@example.test');
    await b.until('state.projects.length === 4');
    const stranger = await openDevice(browser, address, googlePort);
    await stranger.signIn('stranger@example.test');
    await stranger.until("syncBox.textContent.includes('refused access')");
    assert.strictEqual(await stranger.run('state.projects.length'), 0);
  });

  await test('F24 notes added to the same project on two devices are both kept', async () => {
    const asked = b.questions.length;
    for (const [device, note] of [[a, 'from A'], [b, 'from B']]) {
      await device.run(`updateProject('${id}', ({ updates }) => updates.push({ date: today(), note: '${note}' })); clearTimeout(syncTimer)`);
    }
    await a.sync();
    await b.sync();
    await a.sync();
    for (const device of [a, b]) {
      assert.deepStrictEqual(await device.run(`findProject(state, '${id}').updates.slice(-2).map(({ note }) => note).sort()`), ['from A', 'from B']);
    }
    assert.strictEqual(b.questions.length, asked);
  });

  await test('F24 the same detail changed on two devices asks which to keep', async () => {
    for (const [device, mentor] of [[a, 'A'], [b, 'B']]) {
      await device.run(`updateProject('${id}', (project) => { project.mentor = '${mentor}'; }); clearTimeout(syncTimer)`);
    }
    await a.sync();
    await b.sync();
    assert.match(b.questions.at(-1), /same details of "Robot"/);
    await a.sync();
    assert.strictEqual(await a.run(`findProject(state, '${id}').mentor`), 'B');
  });

  await test('Leaving half-typed text asks; a failed save changes nothing', async () => {
    await a.go(`#/project/${id}`);
    await a.type('[name=note]', 'half');
    a.accept = false;
    await a.go('#/projects');
    assert.match(a.questions.at(-1), /lose what you typed/);
    assert.strictEqual(await a.run("document.querySelector('[name=note]').value"), 'half');
    a.accept = true;
    await a.run("window.realSave = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('Full.'); }");
    await a.click('#m2');
    assert.match(await a.error(), /Not saved. Full/);
    assert.strictEqual(await a.run("document.getElementById('m2').checked"), false);
    await a.run('Storage.prototype.setItem = realSave');
    await a.go('#/');
  });

  await test('F21 report: 30 projects print on one page, without phone numbers', async () => {
    await b.run(`clearTimeout(syncTimer); state = structuredClone(state);
      for (let i = state.projects.length; i < 30; i += 1) {
        const copy = structuredClone(state.projects[i % 2 + 1]);
        state.projects.push({ ...copy, id: 'copy' + i, title: 'A usual project title number ' + i });
      }`);
    await b.run("localStorage.setItem('showcase-dark', ''); applyDarkMode()");
    await b.size(360);
    await b.go('#/report');
    assert.doesNotMatch(await b.text(), /98000/);
    assert.match(await b.text(), /30 projects: \d+ Blocked, \d+ At risk/);
    const pdf = Buffer.from((await b.tell('Page.printToPDF', { preferCSSPageSize: true })).data, 'base64');
    if (SHOTS) fs.writeFileSync(path.join(SHOTS, 'report.pdf'), pdf);
    assert.strictEqual(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g).length, 1);
    await b.run('state = loadState(); render()');
  });

  await test('F24 opens offline, keeps changes, and sends them later', async () => {
    await a.sync();
    await a.run('navigator.serviceWorker.ready.then(() => true)');
    await a.open();
    await wait(400);
    await stop(site);
    await stop(google);
    await a.open();
    assert.strictEqual(await a.run('state.projects.length'), 4);
    await a.run(`updateProject('${id}', (project) => { project.mentor = 'Offline'; })`);
    await a.until("syncBox.textContent.includes('Offline')");
    await listen(google, googlePort);
    await listen(site, sitePort);
    await a.sync();
    assert.strictEqual(JSON.parse(online.text).projects.find((project) => project.id === id).mentor, 'Offline');
  });

  await test('F24 signing out removes the data from the device only', async () => {
    await a.press('Sign out');
    await a.until("session === null && document.getElementById('sign-in-form') !== null");
    assert.strictEqual(await a.run("localStorage.getItem('showcase-tracker')"), null);
    assert.strictEqual(JSON.parse(online.text).projects.length, 4);
  });

  const fromDisk = await openDevice(browser, pathToFileURL(path.join(ROOT, 'index.html')).href, googlePort);
  await test('Works when index.html is opened from disk', async () => {
    await fromDisk.signIn('a@example.test');
    await fromDisk.until('state.projects.length === 4');
  });

  await test('No script errors', async () => assert.deepStrictEqual([...a.errors, ...b.errors, ...fromDisk.errors], []));
}

(async () => {
  fs.mkdirSync(DOWNLOADS);
  const [sitePort, googlePort] = [await listen(site), await listen(google)];
  // Blocks every other address, so a mistake here cannot reach the real data.
  const program = spawn(BROWSER, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${path.join(TEMP, 'profile')}`,
    '--no-first-run', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1', 'about:blank'], { stdio: 'ignore' });
  const closed = new Promise((resolve) => { program.on('close', resolve); program.on('error', resolve); });
  try {
    const browser = await connect();
    await runTests(browser, sitePort, googlePort);
    await browser.send('Browser.close');
  } catch (error) {
    failed += 1;
    console.error(error);
    program.kill();
  }
  await closed;
  await Promise.all([stop(site), stop(google)]);
  fs.rmSync(TEMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  console.log(failed ? `${failed} failed` : 'browser tests passed');
  process.exit(failed ? 1 : 0);
})();
