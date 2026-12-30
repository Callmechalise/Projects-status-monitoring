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

// Every project's problems and update notes, newest first. Within a project and day, problems come first, then later notes.
function allUpdates(projects) {
  return projects
    .flatMap((project) => [
      ...project.problems.toReversed().map((problem) => ({ project, date: problem.createdOn, note: problem.text, problem })),
      ...project.updates.toReversed().map(({ date, note }) => ({ project, date, note })),
    ])
    .sort((a, b) => b.date.localeCompare(a.date));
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

// Combines this device's data with the online data, using the last synced copy to tell who changed what.
// Only a project changed on both sides needs an answer from keepMine(title, here, there); a deleted side is undefined.
function mergeData(synced, mine, theirs, keepMine) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const pick = (before, here, there, title) => {
    if (same(here, there) || same(here, before)) return there;
    if (same(there, before)) return here;
    return keepMine(title, here, there) ? here : there;
  };
  const find = (data, id) => data.projects.find((project) => project.id === id);
  const ids = new Set([...theirs.projects, ...mine.projects].map(({ id }) => id));
  const projects = [...ids].map((id) => {
    const here = find(mine, id);
    const there = find(theirs, id);
    return pick(find(synced, id), here, there, (here ?? there).title);
  }).filter(Boolean);

  const settings = structuredClone(theirs.settings);
  for (const key of ['festDate', 'milestones']) {
    settings[key] = pick(synced.settings[key], mine.settings[key], theirs.settings[key], 'Settings');
  }
  for (const category of mine.settings.categories) addCategory(settings, category);
  return { projects, settings };
}

// last is null while automatic backup is off, and empty until its first backup.
function isBackupDue(last, projects, today) {
  return last !== null && last !== today && projects.length > 0;
}

// Phone fields are free text: takes the first number in them, if any.
function firstNumber(phone) {
  return phone.match(/\+?\s*\d[\d\s().-]*/)?.[0].replace(/[^\d+]/g, '') ?? '';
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

if (typeof module !== 'undefined') module.exports = { projectProgress, projectStatus, isWebUrl, dashboardSummary, selectProjects, allUpdates, addCategory, mergeData, isBackupDue, callUrl, whatsAppUrl };
