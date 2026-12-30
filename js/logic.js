const MAX_DAYS_WITHOUT_UPDATE = 3;

function isMilestoneDone(project, id) {
  return project.milestones.some((milestone) => milestone.id === id && milestone.done);
}

function projectProgress(project, milestones) {
  return milestones.reduce((sum, { id, weight }) => sum + (isMilestoneDone(project, id) ? weight : 0), 0);
}

// Dates are YYYY-MM-DD, so they compare as text and parse as whole UTC days.
function daysBetween(from, to) {
  return (Date.parse(to) - Date.parse(from)) / 86400000;
}

// PRD section 7: the first matching rule wins.
function projectStatus(project, milestones, today) {
  const open = milestones.filter(({ id }) => !isMilestoneDone(project, id));
  if (!open.length) return { name: 'Ready', reasons: [] };

  const blocking = project.problems.filter((problem) => problem.blocking && problem.status === 'open');
  if (blocking.length) return { name: 'Blocked', reasons: blocking.map((problem) => problem.text) };

  const reasons = open.filter(({ targetDate }) => targetDate < today).map(({ name }) => `Overdue: ${name}`);
  const quietDays = daysBetween(project.lastUpdatedOn ?? project.addedOn, today);
  if (quietDays > MAX_DAYS_WITHOUT_UPDATE) reasons.push(`No update for ${quietDays} days`);
  return { name: reasons.length ? 'At risk' : 'On track', reasons };
}

function dashboardSummary(projects, settings, today) {
  const counts = { Blocked: 0, 'At risk': 0, 'On track': 0, Ready: 0 };
  const rated = projects.map((project) => ({ project, status: projectStatus(project, settings.milestones, today) }));
  for (const { status } of rated) counts[status.name] += 1;
  const total = projects.reduce((sum, project) => sum + projectProgress(project, settings.milestones), 0);
  return {
    counts,
    average: projects.length ? Math.round(total / projects.length) : 0,
    daysLeft: Math.max(0, daysBetween(today, settings.festDate)),
    attention: ['Blocked', 'At risk'].flatMap((name) => rated.filter(({ status }) => status.name === name)),
  };
}

// The project list's search, filters and order. An empty value means no search, no filter or the order added.
function selectProjects(projects, { search, status, category, sort }, milestones, today) {
  const wanted = search.trim().toLowerCase();
  const found = projects.filter((project) =>
    [project.title, ...project.members.map(({ name }) => name)].some((text) => text.toLowerCase().includes(wanted))
    && (!status || projectStatus(project, milestones, today).name === status)
    && (!category || project.category === category));
  const progress = (project) => projectProgress(project, milestones);
  const updated = (project) => Date.parse(project.lastUpdatedOn ?? project.addedOn);
  const orders = {
    'progress-low': (a, b) => progress(a) - progress(b),
    'progress-high': (a, b) => progress(b) - progress(a),
    'update-old': (a, b) => updated(a) - updated(b),
    'update-new': (a, b) => updated(b) - updated(a),
  };
  return sort ? found.sort(orders[sort]) : found;
}

// Every project's problems and update notes, newest first. Those saved before times were recorded come last in their day.
function allUpdates(projects) {
  return projects
    .flatMap((project) => [
      ...project.problems.toReversed().map((problem) => ({ project, date: problem.createdOn, at: problem.at, note: problem.text, problem })),
      ...project.updates.toReversed().map(({ date, at, note }) => ({ project, date, at, note })),
    ])
    .sort((a, b) => b.date.localeCompare(a.date) || (b.at ?? '').localeCompare(a.at ?? ''));
}

// Adds a typed category just before "Other" and returns the name to store on the project.
function addCategory(settings, typed) {
  const name = typed.trim();
  if (!name) return 'Other';
  const existing = settings.categories.find((category) => category.toLowerCase() === name.toLowerCase());
  if (existing) return existing;
  const other = settings.categories.indexOf('Other');
  settings.categories.splice(other < 0 ? settings.categories.length : other, 0, name);
  return name;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Keeps whichever side changed since before; resolve() decides when both did.
function pickChanged(before, here, there, resolve) {
  if (same(here, there) || same(here, before)) return there;
  if (same(there, before)) return here;
  return resolve();
}

// The list without the given items, each removed once.
function without(list, items) {
  const left = items.map((item) => JSON.stringify(item));
  return list.filter((item) => {
    const found = left.indexOf(JSON.stringify(item));
    if (found >= 0) left.splice(found, 1);
    return found < 0;
  });
}

// Combines a project changed on both sides, so nobody's notes, links, problems or ticks are lost.
// Asks, once, only when both sides changed the same detail.
function mergeProject(before, here, there, keepMine) {
  let answer;
  const ask = () => (answer ??= keepMine(here.title, here, there));
  const merged = { ...there };
  for (const key of Object.keys(here)) {
    merged[key] = pickChanged(before?.[key], here[key], there[key], () => {
      if (key === 'updates' || key === 'links') {
        const old = before?.[key] ?? without(here[key], without(here[key], there[key]));
        return [...without(there[key], without(old, here[key])), ...without(here[key], old)];
      }
      if (key === 'problems' || key === 'milestones') {
        const find = (list, id) => list?.find((item) => item.id === id);
        const ids = new Set([...there[key], ...here[key]].map(({ id }) => id));
        return [...ids].map((id) => {
          const theirs = find(there[key], id);
          return pickChanged(find(before?.[key], id), find(here[key], id), theirs, () => theirs ?? find(here[key], id));
        }).filter(Boolean);
      }
      if (key === 'lastUpdatedOn') return (here[key] ?? '') > (there[key] ?? '') ? here[key] : there[key];
      return ask() ? here[key] : there[key];
    });
  }
  return merged;
}

// Combines this device's data with the online data, using the last synced copy to tell who changed what.
// keepMine(title, here, there) answers what cannot be combined; a deleted side is undefined.
function mergeData(synced, mine, theirs, keepMine) {
  const find = (data, id) => data.projects.find((project) => project.id === id);
  const ids = new Set([...theirs.projects, ...mine.projects].map(({ id }) => id));
  const projects = [...ids].map((id) => {
    const here = find(mine, id);
    const there = find(theirs, id);
    const before = find(synced, id);
    return pickChanged(before, here, there, () => {
      if (here && there) return mergeProject(before, here, there, keepMine);
      return keepMine((here ?? there).title, here, there) ? here : there;
    });
  }).filter(Boolean);

  const settings = structuredClone(theirs.settings);
  for (const key of ['festDate', 'milestones']) {
    const [here, there] = [mine.settings[key], theirs.settings[key]];
    settings[key] = pickChanged(synced.settings[key], here, there, () => (keepMine('Settings', here, there) ? here : there));
  }
  for (const category of mine.settings.categories) addCategory(settings, category);
  return { projects, settings };
}

// last is null while automatic backup is off, and empty until its first backup.
function isBackupDue(last, projects, today) {
  return last !== null && last !== today && projects.length > 0;
}

// Phone fields are free text: takes the first number in them, if any. Short ones, as in "after 5pm", are not phone numbers.
function firstNumber(phone) {
  const numbers = [...phone.matchAll(/\+?\s*\d[\d\s().-]*/g)].map(([text]) => text.replace(/[^\d+]/g, ''));
  const number = numbers.find((text) => text.length >= 5) ?? '';
  // Two Nepali mobiles with only a space or dash between them would be dialled as one.
  return number.replace(/^((?:(?:\+|00)?977)?9[678]\d{8})(?:(?:00)?977)?9[678]\d{8}.*$/, '$1');
}

function callUrl(phone) {
  const number = firstNumber(phone);
  return number ? `tel:${number}` : null;
}

// WhatsApp needs the country code. Only Nepali mobile numbers get one added; guessing for others could message a stranger.
function whatsAppUrl(phone) {
  const number = firstNumber(phone).replace(/^00/, '+').replace(/^(?:977)?(9[678]\d{8})$/, '+977$1');
  return /^\+\d{8,15}$/.test(number) ? `https://wa.me/${number.slice(1)}` : null;
}

// Links are typed or imported, so anything but http(s), such as javascript:, is refused.
function isWebUrl(url) {
  try {
    return ['http:', 'https:'].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}

const CSV_COLUMNS = ['Title', 'Category', 'Description', 'Mentor', 'Leader', 'Leader phone',
  ...[2, 3, 4, 5].flatMap((n) => [`Member ${n}`, `Member ${n} phone`])];

function parseCsv(text) {
  const rows = [[]];
  let end = 0;
  for (const [all, quoted, plain, after] of text.matchAll(/(?:"([^"]*(?:""[^"]*)*)"|([^",\r\n]*))(,|\r?\n|$)/gy)) {
    rows.at(-1).push((quoted?.replaceAll('""', '"') ?? plain).trim());
    if (after !== ',') rows.push([]);
    end += all.length;
  }
  if (end !== text.length) throw new Error('Its quotation marks are broken. Save it again as CSV.');
  return rows;
}

// Reads the filled-in template. Any bad row refuses the whole file, so nothing is half added.
function csvProjects(text) {
  if (text.includes('\uFFFD')) throw new Error('Some letters cannot be read. Save the file as "CSV UTF-8".');
  const [header, ...rows] = parseCsv(text.replace(/^\uFEFF/, ''));
  const names = header.map((name) => name.toLowerCase());
  for (const name of ['Title', 'Leader']) {
    if (!names.includes(name.toLowerCase())) throw new Error(`It has no "${name}" column. Use the template, saved as CSV with commas.`);
  }
  const projects = rows.flatMap((row, i) => {
    if (!row.some(Boolean)) return [];
    const get = (name) => row[names.indexOf(name.toLowerCase())] ?? '';
    const fail = (problem) => { throw new Error(`Row ${i + 2}: ${problem}`); };
    if (row.length > header.length) fail('it has more cells than the heading row.');
    const members = ['Leader', 'Member 2', 'Member 3', 'Member 4', 'Member 5'].map((column, position) => {
      const member = { name: get(column), role: '', phone: get(`${column} phone`), isLeader: position === 0 };
      if (/^\d(\.\d+)?e\+\d+$/i.test(member.phone)) fail(`the spreadsheet shortened the phone number to ${member.phone}. Format that column as text and type it again.`);
      if (member.phone && !member.name) fail(`"${column} phone" is filled in but "${column}" is empty.`);
      return member;
    }).filter(({ name }) => name);
    if (!get('Title')) fail('the title is empty.');
    if (!get('Leader')) fail('the leader is empty.');
    return [{ title: get('Title'), category: get('Category'), description: get('Description'), mentor: get('Mentor'), members }];
  });
  if (!projects.length) throw new Error('It has no projects.');
  return projects;
}

// Text starting like a formula gets a leading quote, so a spreadsheet does not run it. Phone numbers such as +977 are left alone.
function toCsv(rows) {
  const cell = (value) => {
    const text = String(value ?? '');
    const isFormula = /^[=@\t\r]|^[+-](?![\d\s().-]*$)/.test(text);
    return `"${(isFormula ? `'${text}` : text).replaceAll('"', '""')}"`;
  };
  // The mark at the start makes Excel read the file as UTF-8.
  return `\uFEFF${rows.map((row) => `${row.map(cell).join(',')}\r\n`).join('')}`;
}

function projectRows(projects, milestones, today) {
  return [
    ['Title', 'Status', 'Progress (%)', 'Category', 'Leader', 'Leader phone', 'Other members', 'Mentor', 'Needs attention', 'Last updated'],
    ...projects.map((project) => {
      const { name, reasons } = projectStatus(project, milestones, today);
      const leader = project.members.find(({ isLeader }) => isLeader);
      const others = project.members.filter((member) => member !== leader).map((member) => member.name);
      return [project.title, name, projectProgress(project, milestones), project.category, leader?.name, leader?.phone,
        others.join('; '), project.mentor, reasons.join('; '), project.lastUpdatedOn];
    }),
  ];
}

if (typeof module !== 'undefined') module.exports = { projectProgress, projectStatus, isWebUrl, dashboardSummary, selectProjects, allUpdates, addCategory, mergeData, isBackupDue, callUrl, whatsAppUrl, CSV_COLUMNS, csvProjects, toCsv, projectRows };
