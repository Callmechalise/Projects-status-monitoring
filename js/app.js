const DARK_KEY = 'showcase-dark';
function applyDarkMode() {
  document.documentElement.toggleAttribute('data-dark', localStorage.getItem(DARK_KEY) !== null);
}
applyDarkMode();

let state;
let drawnOn;

const app = document.getElementById('app');
const errorBox = document.getElementById('error');

function showError(message) {
  errorBox.textContent = message;
  errorBox.hidden = false;
  errorBox.scrollIntoView({ block: 'nearest' });
}

// Children are added as text nodes, so saved text never runs as HTML.
function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

// Every change goes through here: if the save fails, the state on screen stays as it was.
function commit(change) {
  return replaceState(() => {
    // Read again: this tab may have missed another tab's save, and would erase it.
    const next = loadState();
    change(next);
    return next;
  });
}

function replaceState(makeNext) {
  errorBox.hidden = true;
  try {
    const next = makeNext();
    saveState(next);
    state = next;
    scheduleSync();
    return true;
  } catch (error) {
    showError(`Not saved. ${error.message}`);
    return false;
  }
}

function showDate(date) {
  return new Date(`${date}T00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function statusBadge({ name }) {
  return el('span', { class: `badge ${name.toLowerCase().replace(' ', '-')}` }, name);
}

function progressBar(project) {
  const percent = projectProgress(project, state.settings.milestones);
  return el('div', { class: 'progress' },
    el('progress', { max: 100, value: percent, 'aria-label': 'Progress' }), `${percent}%`);
}

// Explicit roles: the phone layout changes display, which can drop table semantics.
function table(columns, rows) {
  return el('table', { role: 'table' },
    el('thead', { role: 'rowgroup' }, el('tr', { role: 'row' },
      ...columns.map((name) => el('th', { role: 'columnheader', scope: 'col' }, name)))),
    el('tbody', { role: 'rowgroup' }, ...rows.map((cells) => el('tr', { role: 'row' },
      ...cells.map((cell, i) => el('td', { role: 'cell', 'data-label': columns[i] }, cell || '-'))))));
}

// The number as a call link with WhatsApp beside it, or plain text when it holds no number.
function phoneLinks({ name, phone }) {
  const call = callUrl(phone);
  if (!call) return phone;
  const chat = whatsAppUrl(phone);
  return el('div', { class: 'phone' }, el('a', { href: call, 'aria-label': `Call ${name}, ${phone}` }, phone),
    ...(chat ? [el('a', { href: chat, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `WhatsApp ${name}` }, 'WhatsApp')] : []));
}

function renderDashboard() {
  const { counts, average, daysLeft, attention } = dashboardSummary(state.projects, state.settings, today());
  const box = (label, ...content) => el('section', {}, el('div', { class: 'muted' }, label), ...content);
  const items = attention.map(({ project, status }) => el('li', {},
    el('div', { class: 'heading' }, statusBadge(status), el('a', { href: `#/project/${project.id}` }, project.title)),
    ...status.reasons.map((reason) => el('div', {}, reason))));
  app.replaceChildren(
    el('div', { class: 'top' }, el('h2', {}, 'Dashboard'), el('div', { class: 'actions' },
      el('a', { class: 'button', href: '#/report' }, 'Report'), el('a', { class: 'button primary', href: '#/new' }, 'Add project'))),
    el('div', { class: 'boxes' },
      box('Days left', el('strong', {}, String(daysLeft)), `to ${showDate(state.settings.festDate)}`),
      box('Projects', el('strong', {}, String(state.projects.length))),
      box('Average progress', el('strong', {}, `${average}%`)),
      ...Object.entries(counts).map(([name, count]) => el('section', {}, statusBadge({ name }), el('strong', {}, String(count))))),
    el('section', {}, el('h3', {}, `Needs attention (${attention.length})`),
      items.length ? el('ul', { class: 'log' }, ...items)
        : el('p', {}, state.projects.length ? 'No project needs attention today.' : 'No projects yet.')));
}

// One printed page for faculty, so it has no phone numbers.
function renderReport() {
  const { counts, average, daysLeft } = dashboardSummary(state.projects, state.settings, today());
  const print = el('button', { type: 'button', class: 'primary' }, 'Print or save as PDF');
  print.addEventListener('click', () => window.print());
  const rows = state.projects.map((project) => {
    const status = projectStatus(project, state.settings.milestones, today());
    return [project.title, project.members.find(({ isLeader }) => isLeader)?.name, statusBadge(status),
      `${projectProgress(project, state.settings.milestones)}%`, status.reasons.join('; ')];
  });
  app.replaceChildren(
    el('div', { class: 'top' }, el('h2', {}, `Project status report, ${showDate(today())}`), print),
    el('p', {}, `${state.projects.length} projects: ${Object.entries(counts).map(([name, count]) => `${count} ${name}`).join(', ')}. `
      + `Average progress ${average}%. ${daysLeft} days left to ${showDate(state.settings.festDate)}.`),
    table(['Title', 'Leader', 'Status', 'Progress', 'Needs attention'], rows));
}

// Made once and reused, so the choices stay after opening a project or a redraw.
let listControls;

function listField(name) {
  return listControls.querySelector(`[name=${name}]`);
}

function fillListControls() {
  if (!listControls) {
    listControls = document.getElementById('list-controls-template').content.cloneNode(true).querySelector('div');
    listControls.addEventListener('input', drawProjects);
  }
  const category = listField('category');
  const chosen = category.value;
  // Projects can keep a category that was since removed from settings.
  const names = new Set([...state.settings.categories, ...state.projects.map((project) => project.category)].filter(Boolean));
  category.replaceChildren(el('option', { value: '' }, 'All'), ...[...names].map((name) => el('option', { value: name }, name)));
  category.value = names.has(chosen) ? chosen : '';
}

function renderList() {
  const top = el('div', { class: 'top' },
    el('h2', { id: 'project-count', role: 'status' }),
    el('a', { class: 'button primary', href: '#/new' }, 'Add project'));
  if (!state.projects.length) {
    top.firstChild.textContent = 'Projects (0)';
    app.replaceChildren(top, el('p', {}, 'No projects yet.'));
    return;
  }
  const focused = document.activeElement;
  fillListControls();
  app.replaceChildren(top, listControls, el('div', { id: 'project-rows' }));
  drawProjects();
  if (focused.isConnected) focused.focus();
}

// Redraws only the results, so the search box keeps its cursor while typing.
function drawProjects() {
  const choice = Object.fromEntries(['search', 'status', 'category', 'sort'].map((name) => [name, listField(name).value]));
  const projects = selectProjects(state.projects, choice, state.settings.milestones, today());
  const total = state.projects.length;
  document.getElementById('project-count').textContent = `Projects (${projects.length < total ? `${projects.length} of ` : ''}${total})`;
  const results = document.getElementById('project-rows');
  if (!projects.length) {
    results.replaceChildren(el('p', {}, 'No projects match. Change the search or filters.'));
    return;
  }

  const columns = ['Title', 'Status', 'Progress', 'Category', 'Leader', 'Phone', 'Mentor', 'Actions'];
  const rows = projects.map((project) => {
    const leader = project.members.find((member) => member.isLeader);
    const remove = el('button', { type: 'button', class: 'danger', 'aria-label': `Delete ${project.title}` }, 'Delete');
    remove.addEventListener('click', () => deleteProject(project));
    const actions = el('div', { class: 'actions' },
      el('a', { class: 'button', href: `#/edit/${project.id}`, 'aria-label': `Edit ${project.title}` }, 'Edit'), remove);
    return [
      el('a', { href: `#/project/${project.id}` }, project.title),
      statusBadge(projectStatus(project, state.settings.milestones, today())),
      progressBar(project),
      project.category, leader?.name, leader && phoneLinks(leader), project.mentor, actions,
    ];
  });
  results.replaceChildren(table(columns, rows));
}

function renderUpdates() {
  const updates = allUpdates(state.projects);
  const items = updates.map(({ project, date, note, problem }) => el('li', {},
    el('div', { class: 'heading' },
      problem ? el('span', { class: 'badge blocked' }, 'Problem') : el('span', { class: 'badge at-risk' }, 'Update'),
      el('a', { href: `#/project/${project.id}` }, project.title)),
    el('div', { class: 'muted' }, [showDate(date), problem?.type, problem?.blocking && 'blocking',
      problem?.resolvedOn && `resolved ${showDate(problem.resolvedOn)}`].filter(Boolean).join(', ')), el('div', { class: 'multiline' }, note)));
  app.replaceChildren(
    el('div', { class: 'top' }, el('h2', {}, `Updates (${updates.length})`)),
    el('section', {}, items.length ? el('ul', { class: 'log' }, ...items) : el('p', {}, 'No updates yet.')));
}

function deleteProject({ id, title }) {
  if (!confirm(`Delete "${title}" and everything recorded for it? This cannot be undone.`)) return;
  commit((next) => { next.projects = next.projects.filter((project) => project.id !== id); });
  render();
}

function findProject(data, id) {
  const project = data.projects.find((item) => item.id === id);
  if (!project) throw new Error('This project was deleted in another tab.');
  return project;
}

function updateProject(id, change) {
  const saved = commit((next) => change(findProject(next, id)));
  render();
  return saved;
}

function setMilestone(projectId, milestoneId, done) {
  updateProject(projectId, (project) => {
    const milestone = project.milestones.find(({ id }) => id === milestoneId);
    milestone.done = done;
    milestone.doneOn = done ? today() : null;
    if (done) project.lastUpdatedOn = today();
  });
  document.getElementById(milestoneId)?.focus();
}

// Reuses the form already on screen, so redrawing the page keeps half-typed text.
function addForm(kind, projectId, add) {
  const id = `${kind}-${projectId}`;
  const existing = document.getElementById(id);
  if (existing) return existing;
  const form = document.getElementById(`${kind}-template`).content.cloneNode(true).querySelector('form');
  form.id = id;
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const fields = Object.fromEntries([...new FormData(form)].map(([name, value]) => [name, value.trim()]));
    const saved = updateProject(projectId, (project) => {
      if (Object.values(fields).includes('')) throw new Error('Fill in every field.');
      add(project, fields);
      project.lastUpdatedOn = today();
    });
    if (!saved) return;
    form.reset();
    delete form.dataset.typed;
  });
  return form;
}

function milestoneSection(project) {
  return el('section', {}, el('h3', {}, 'Milestones'), ...state.settings.milestones.map(({ id, name, weight, targetDate }) => {
    const { done, doneOn } = project.milestones.find((milestone) => milestone.id === id);
    const box = el('input', { type: 'checkbox', id });
    box.checked = done;
    box.addEventListener('change', () => setMilestone(project.id, id, box.checked));
    return el('label', { class: 'milestone' }, box, el('span', {}, `${name} (${weight}%)`),
      el('span', { class: 'muted' }, done ? `Done ${showDate(doneOn)}` : `Due ${showDate(targetDate)}`));
  }),
  // Each tick is already saved, so this only leaves the page.
  el('a', { class: 'button primary', href: '#/projects' }, 'Done'));
}

function updateSection(project) {
  const form = addForm('note', project.id, ({ updates }, { note }) => updates.push({ date: today(), at: new Date().toISOString(), note }));
  const items = project.updates.toReversed().map(({ date, note }) =>
    el('li', {}, el('div', { class: 'muted' }, showDate(date)), el('div', { class: 'multiline' }, note)));
  return el('section', {}, el('h3', {}, 'Updates'), form, el('ul', { class: 'log' }, ...items));
}

function problemSection(project) {
  const form = addForm('problem', project.id, ({ problems }, { text, type, blocking }) => problems.push({
    id: crypto.randomUUID(), text, type, blocking: Boolean(blocking), status: 'open', createdOn: today(), at: new Date().toISOString(), resolvedOn: null,
  }));
  const isOpen = (problem) => problem.status === 'open';
  const sorted = [...project.problems.filter(isOpen), ...project.problems.filter((problem) => !isOpen(problem))];
  const items = sorted.map((problem) => {
    const { id, text, type, blocking, createdOn, resolvedOn } = problem;
    const dates = isOpen(problem) ? `since ${showDate(createdOn)}` : `resolved ${showDate(resolvedOn)}`;
    const item = el('li', {}, el('div', {}, text), el('div', { class: 'muted' }, `${type}, ${dates}`));
    if (!isOpen(problem)) return item;
    if (blocking) item.prepend(el('span', { class: 'badge blocked' }, 'Blocking'));
    const resolve = el('button', { type: 'button', 'aria-label': `Resolve ${text}` }, 'Resolve');
    resolve.addEventListener('click', () => updateProject(project.id, (target) => {
      Object.assign(target.problems.find((other) => other.id === id), { status: 'resolved', resolvedOn: today() });
      target.lastUpdatedOn = today();
    }));
    item.append(resolve);
    return item;
  });
  return el('section', {}, el('h3', {}, 'Problems and help'), form, el('ul', { class: 'log' }, ...items));
}

function linkSection(project) {
  const form = addForm('link', project.id, ({ links }, { label, url }) => {
    if (!isWebUrl(url)) throw new Error('A link must start with http:// or https://.');
    links.push({ label, url });
  });
  const items = project.links.map(({ label, url }) => {
    const remove = el('button', { type: 'button', 'aria-label': `Remove ${label}` }, 'Remove');
    remove.addEventListener('click', () => {
      if (!confirm(`Remove the link "${label}"?`)) return;
      updateProject(project.id, (target) => {
        const index = target.links.findIndex((link) => link.label === label && link.url === url);
        if (index >= 0) target.links.splice(index, 1);
      });
    });
    const link = isWebUrl(url) ? el('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, label) : label;
    return el('li', { class: 'top' }, link, remove);
  });
  return el('section', {}, el('h3', {}, 'Proof of work'), form, el('ul', { class: 'log' }, ...items));
}

function teamSection(project) {
  const team = project.members.map((member) =>
    el('li', {}, [member.name, member.isLeader && 'Leader', member.role].filter(Boolean).join(' · '),
      ...(member.phone ? [' · ', phoneLinks(member)] : [])));
  return el('section', {}, el('h3', {}, 'Team'), el('ul', {}, ...team),
    el('p', {}, `Mentor: ${project.mentor || '-'}`), el('p', {}, `Category: ${project.category || '-'}`),
    ...(project.description ? [el('p', { class: 'multiline' }, project.description)] : []));
}

function renderDetail(project) {
  const status = projectStatus(project, state.settings.milestones, today());
  const focused = document.activeElement;
  app.replaceChildren(
    el('p', {}, el('a', { class: 'button', href: '#/projects' }, 'All projects')),
    el('div', { class: 'top' }, el('h2', {}, project.title),
      el('a', { class: 'button', href: `#/edit/${project.id}` }, 'Edit details')),
    el('section', {}, statusBadge(status), ...status.reasons.map((reason) => el('p', {}, reason)), progressBar(project),
      el('p', { class: 'muted' }, project.lastUpdatedOn ? `Last updated ${showDate(project.lastUpdatedOn)}` : `No updates since it was added on ${showDate(project.addedOn)}`)),
    el('div', { class: 'columns' },
      el('div', {}, milestoneSection(project), updateSection(project)),
      el('div', {}, problemSection(project), linkSection(project), teamSection(project))));
  if (focused.isConnected) focused.focus();
}

function renderForm(project) {
  const form = document.getElementById('form-template').content.cloneNode(true).querySelector('form');
  const fields = form.elements;
  const members = form.querySelector('#members');

  function addMember(member = {}) {
    const row = document.getElementById('member-template').content.cloneNode(true).querySelector('.member');
    for (const key of ['name', 'role', 'phone']) row.querySelector(`.${key}`).value = member[key] ?? '';
    row.querySelector('[type=radio]').checked = Boolean(member.isLeader);
    row.querySelector('.remove').addEventListener('click', () => {
      row.remove();
      if (!members.children.length) addMember({ isLeader: true });
    });
    members.append(row);
    return row;
  }

  form.querySelector('h2').textContent = project ? 'Edit project' : 'Add project';
  // Keep a category that was since removed from settings, or saving would clear it.
  const categories = new Set([...state.settings.categories, project?.category, 'Other'].filter(Boolean));
  fields.category.append(...[...categories].map((name) => el('option', { value: name }, name)));
  for (const key of ['title', 'category', 'description', 'mentor']) fields[key].value = project?.[key] ?? '';
  const newCategory = form.querySelector('#new-category');
  newCategory.hidden = fields.category.value !== 'Other';
  fields.category.addEventListener('change', () => {
    newCategory.hidden = fields.category.value !== 'Other';
    if (!newCategory.hidden) fields.newCategory.focus();
  });
  (project?.members ?? [{ isLeader: true }]).forEach(addMember);
  form.querySelector('#add-member').addEventListener('click', () => addMember().querySelector('.name').focus());

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const details = {
      title: fields.title.value.trim(),
      category: fields.category.value,
      description: fields.description.value.trim(),
      mentor: fields.mentor.value.trim(),
      members: [...members.children].map((row) => ({
        name: row.querySelector('.name').value.trim(),
        role: row.querySelector('.role').value.trim(),
        phone: row.querySelector('.phone').value.trim(),
        isLeader: row.querySelector('[type=radio]').checked,
      })),
    };
    const detailsOf = ({ title, category, description, mentor, members }) =>
      JSON.stringify([title, category, description, mentor, members]);
    const current = project && state.projects.find(({ id }) => id === project.id);
    if (current && detailsOf(current) !== detailsOf(project)
      && !confirm('These details were changed on another device or tab while this form was open.\n\nOK replaces them with this form. Cancel saves nothing.')) return;
    const saved = commit((next) => {
      if (details.category === 'Other') details.category = addCategory(next.settings, fields.newCategory.value);
      if (!project) {
        next.projects.push(newProject(details, next.settings));
        return;
      }
      Object.assign(findProject(next, project.id), details);
    });
    if (!saved) return;
    delete form.dataset.typed;
    location.hash = '#/projects';
  });

  app.replaceChildren(form);
  fields.title.focus();
}

function download(text, name, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  el('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function downloadBackup() {
  download(JSON.stringify(state, null, 2), `showcase-backup-${today()}.json`);
}

// Holds the date of the last automatic backup. Kept per device, so other people's devices do not collect the files.
const AUTO_BACKUP_KEY = 'showcase-auto-backup';

// Called after each sync, so the file has the latest online data when there is a connection.
function autoBackup() {
  if (!isBackupDue(localStorage.getItem(AUTO_BACKUP_KEY), state.projects, today())) return;
  localStorage.setItem(AUTO_BACKUP_KEY, today());
  downloadBackup();
  showLastBackup();
}

function showLastBackup() {
  const note = document.getElementById('last-backup');
  const last = localStorage.getItem(AUTO_BACKUP_KEY);
  if (note) note.textContent = last === null ? 'Off on this device.' : last ? `Last automatic backup: ${showDate(last)}.` : 'Waiting for the next sync.';
}

async function restoreBackup(file) {
  let data;
  try {
    data = parseData(await file.text());
  } catch (error) {
    showError(`Not restored, so nothing was changed. "${file.name}" is not a usable backup. ${error.message}`);
    return;
  }
  const current = state ? `the ${state.projects.length} projects saved here` : 'the unreadable data saved here';
  if (!confirm(`Replace ${current} with the ${data.projects.length} projects in "${file.name}"? Your other devices will change too. This cannot be undone.`)) return;
  if (!replaceState(() => data)) return;
  location.hash = '#/';
  render();
}

function fileInput(accept, use) {
  const input = el('input', { type: 'file', accept });
  input.addEventListener('change', async () => {
    if (input.files.length) await use(input.files[0]);
    input.value = '';
  });
  return input;
}

async function importCsv(file) {
  errorBox.hidden = true;
  let rows;
  try {
    rows = csvProjects(await file.text());
  } catch (error) {
    showError(`Nothing was added from "${file.name}". ${error.message}`);
    return;
  }
  const known = new Set(state.projects.map(({ title }) => title.toLowerCase()));
  const fresh = rows.filter(({ title }) => !known.has(title.toLowerCase()));
  const skipped = rows.length - fresh.length;
  if (!fresh.length) {
    showError('Nothing was added: every title in this file is already in the project list.');
    return;
  }
  if (!confirm(`Add ${fresh.length} projects from "${file.name}"?${skipped ? ` ${skipped} with a title already in the list will be skipped.` : ''}`)) return;
  const saved = commit((next) => {
    for (const details of fresh) {
      const category = details.category && addCategory(next.settings, details.category);
      next.projects.push(newProject({ ...details, category }, next.settings));
    }
  });
  if (saved) location.hash = '#/projects';
}

function spreadsheetSection() {
  const list = el('button', { type: 'button' }, 'Download project list');
  list.addEventListener('click', () => download(
    toCsv(projectRows(state.projects, state.settings.milestones, today())), `showcase-projects-${today()}.csv`, 'text/csv'));
  const template = el('button', { type: 'button' }, 'Download empty template');
  template.addEventListener('click', () => download(toCsv([CSV_COLUMNS]), 'project-template.csv', 'text/csv'));
  return el('section', {}, el('h3', {}, 'Spreadsheet'),
    el('p', {}, 'The project list opens in Excel or Google Sheets. It contains names and phone numbers, so keep it private.'), list,
    el('p', {}, 'To add many projects at once, fill in the template, one project per row, and save it as CSV UTF-8. Title and Leader are required.'), template,
    el('label', {}, 'Add projects from a CSV file', fileInput('.csv,text/csv', importCsv)));
}

// A form being typed in stays when the page redraws; otherwise it shows the latest settings.
function milestoneForm() {
  const existing = document.getElementById('milestone-form');
  if (existing && 'typed' in existing.dataset) return existing;
  const form = el('form', { id: 'milestone-form' }, ...state.settings.milestones.map(({ id, name, weight, targetDate }) =>
    el('div', { class: 'milestone-edit', 'data-id': id },
      el('label', {}, 'Milestone', el('input', { name: 'name', value: name, required: '' })),
      el('label', {}, 'Weight (%)', el('input', { name: 'weight', type: 'number', min: 0, max: 100, value: weight, required: '' })),
      el('label', {}, 'Target date', el('input', { name: 'targetDate', type: 'date', value: targetDate, required: '' })))),
  el('div', {}, el('button', { class: 'primary' }, 'Save milestones')));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const milestones = [...form.querySelectorAll('.milestone-edit')].map((row) => {
      const value = (name) => row.querySelector(`[name=${name}]`).value.trim();
      return { id: row.dataset.id, name: value('name'), weight: Number(value('weight')), targetDate: value('targetDate') };
    });
    const total = milestones.reduce((sum, { weight }) => sum + weight, 0);
    const saved = commit((next) => {
      if (milestones.some(({ name }) => !name)) throw new Error('Every milestone needs a name.');
      if (total !== 100) throw new Error(`The weights must total 100. They total ${total}.`);
      next.settings.milestones = milestones;
    });
    if (!saved) return;
    delete form.dataset.typed;
    render();
    document.getElementById('milestone-note').textContent = 'Saved.';
  });
  return form;
}

function restoreSection() {
  return el('section', {}, el('h3', {}, 'Restore a backup'),
    el('p', {}, 'This replaces everything, for everyone who signs in. You are asked to confirm first.'),
    el('label', {}, 'Backup file', fileInput('.json,application/json', restoreBackup)));
}

const SIGN_IN_ERRORS = {
  OFFLINE: 'No connection. Signing in needs the internet.',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many tries. Wait a few minutes, then try again.',
  USER_DISABLED: 'This account is turned off.',
};

function renderSignIn() {
  const form = document.getElementById('sign-in-template').content.cloneNode(true).querySelector('form');
  const button = form.querySelector('button');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.hidden = true;
    button.disabled = true;
    try {
      await signIn(form.elements.email.value.trim(), form.elements.password.value);
    } catch (error) {
      const wrong = ['INVALID_LOGIN_CREDENTIALS', 'INVALID_PASSWORD', 'INVALID_EMAIL', 'EMAIL_NOT_FOUND'].includes(error.code);
      showError(wrong ? 'Wrong email or password.' : SIGN_IN_ERRORS[error.code] ?? `Could not sign in. ${error.message}`);
      return;
    } finally {
      button.disabled = false;
    }
    render();
    scheduleSync();
  });
  app.replaceChildren(form);
}

function renderSettings() {
  const focused = document.activeElement;
  const save = el('button', { type: 'button', class: 'primary' }, 'Download backup');
  save.addEventListener('click', downloadBackup);
  const dark = el('input', { type: 'checkbox', id: 'dark-mode' });
  dark.checked = localStorage.getItem(DARK_KEY) !== null;
  dark.addEventListener('change', () => {
    if (dark.checked) localStorage.setItem(DARK_KEY, '');
    else localStorage.removeItem(DARK_KEY);
    applyDarkMode();
  });
  const auto = el('input', { type: 'checkbox', id: 'auto-backup', 'aria-describedby': 'last-backup' });
  auto.checked = localStorage.getItem(AUTO_BACKUP_KEY) !== null;
  auto.addEventListener('change', () => {
    if (auto.checked) localStorage.setItem(AUTO_BACKUP_KEY, '');
    else localStorage.removeItem(AUTO_BACKUP_KEY);
    showLastBackup();
    sync();
  });
  app.replaceChildren(
    el('div', { class: 'top' }, el('h2', {}, 'Settings')),
    el('section', {}, el('h3', {}, 'Back up'),
      el('p', {}, 'Data is saved online and on this device. Download a backup at the end of each day. It contains names and phone numbers, so keep it private.'), save,
      el('label', { class: 'check' }, auto, 'Download a backup automatically, once a day when this app is open'),
      el('p', { id: 'last-backup', class: 'muted', role: 'status' })),
    restoreSection(),
    spreadsheetSection(),
    el('section', {}, el('h3', {}, 'Milestones'),
      el('p', {}, 'Changes apply to every project, for everyone. The weights must total 100.'),
      milestoneForm(), el('p', { id: 'milestone-note', role: 'status' })),
    el('section', {}, el('h3', {}, 'Appearance'), el('label', { class: 'check' }, dark, 'Dark mode on this device')));
  showLastBackup();
  if (focused.isConnected) focused.focus();
}

// Shown when saved data is unreadable: keep a copy, then take the online data or restore a backup.
function renderRecovery() {
  const save = el('button', { type: 'button' }, 'Download the unreadable data');
  save.addEventListener('click', () => download(localStorage.getItem(STORAGE_KEY), `showcase-unreadable-${today()}.json`));
  const online = el('button', { type: 'button' }, 'Use the online data');
  online.hidden = !session;
  online.addEventListener('click', () => {
    if (!confirm('Remove the unreadable data from this device and load the online data?')) return;
    dropLocalData();
    if (load()) render();
    sync();
  });
  app.replaceChildren(el('section', {}, el('h3', {}, 'Keep a copy first'), el('div', { class: 'actions' }, save, online)), restoreSection());
}

function render() {
  drawnOn = today();
  document.querySelector('nav').hidden = !session;
  document.getElementById('account').hidden = !session;
  if (!session) {
    renderSignIn();
    return;
  }
  const [, view, id] = location.hash.split('/');
  const project = state.projects.find((item) => item.id === id);
  if (view === 'new') renderForm();
  else if (view === 'edit' && project) renderForm(project);
  else if (view === 'project' && project) renderDetail(project);
  else if (view === 'projects') renderList();
  else if (view === 'updates') renderUpdates();
  else if (view === 'report') renderReport();
  else if (view === 'settings') renderSettings();
  else renderDashboard();
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === (location.hash || '#/')) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

// Redraws after data changed elsewhere. The add/edit form is left alone.
function redraw() {
  if (!document.getElementById('project-form')) render();
}

function load() {
  try {
    state = loadState();
    errorBox.hidden = true;
    return true;
  } catch (error) {
    state = null;
    showError(`Saved data could not be read, so nothing was changed. ${error.message}`);
    renderRecovery();
    return false;
  }
}

// Another tab saved: load it, or this tab's next save would overwrite it.
addEventListener('storage', (event) => {
  if (event.key === STORAGE_KEY && load()) redraw();
});

// Marks forms the user typed in, so leaving them can ask first.
app.addEventListener('input', ({ target }) => {
  if (target.form) target.form.dataset.typed = '';
});
const hasTyped = () => app.querySelector('form[data-typed]:not(#sign-in-form)') !== null;

addEventListener('beforeunload', (event) => {
  if (hasTyped()) event.preventDefault();
});

addEventListener('hashchange', ({ oldURL }) => {
  if (!state) return;
  if (hasTyped() && !confirm('Leave this page and lose what you typed?')) {
    history.pushState(null, '', oldURL);
    return;
  }
  errorBox.hidden = true;
  render();
});

// A page left open overnight would keep showing yesterday's status.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && state && drawnOn !== today()) redraw();
});

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});

if (load()) render();
