const STORAGE_KEY = 'showcase-tracker';

const DEFAULT_SETTINGS = {
  festDate: '2027-01-14',
  milestones: [
    { id: 'm1', name: 'Idea and scope fixed', weight: 10, targetDate: '2027-01-01' },
    { id: 'm2', name: 'Design and materials ready', weight: 15, targetDate: '2027-01-04' },
    { id: 'm3', name: 'Core build working', weight: 40, targetDate: '2027-01-08' },
    { id: 'm4', name: 'Tested and bugs fixed', weight: 20, targetDate: '2027-01-11' },
    { id: 'm5', name: 'Demo ready (poster, pitch, demo)', weight: 15, targetDate: '2027-01-13' },
  ],
  categories: ['Software', 'Hardware', 'Science', 'Other'],
};

const isText = (value) => typeof value === 'string';
const isName = (value) => isText(value) && value.trim() !== '';
// IDs go into page addresses, where a slash would cut them short.
const isId = (value) => isText(value) && /^[\w-]+$/.test(value);
const isFlag = (value) => typeof value === 'boolean';
const isDate = (value) => isText(value) && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
const isDateOrNull = (value) => value === null || isDate(value);
// Missing on updates and problems saved before times were recorded.
const isTimeOrMissing = (value) => value === undefined || (isText(value) && !Number.isNaN(Date.parse(value)));
const fits = (item, shape) => Object.entries(shape).every(([key, isValid]) => isValid(item?.[key]));
const listOf = (shape) => (value) => Array.isArray(value) && value.every((item) => fits(item, shape));

const PROJECT_SHAPE = {
  id: isId, title: isName, category: isText, description: isText, mentor: isText,
  addedOn: isDate, lastUpdatedOn: isDateOrNull,
  members: listOf({ name: isText, role: isText, phone: isText, isLeader: isFlag }),
  milestones: listOf({ id: isId, done: isFlag, doneOn: isDateOrNull }),
  problems: listOf({
    id: isId, text: isText, type: isText, blocking: isFlag, createdOn: isDate, resolvedOn: isDateOrNull, at: isTimeOrMissing,
    status: (value) => ['open', 'resolved'].includes(value),
  }),
  links: listOf({ label: isText, url: isText }),
  updates: listOf({ date: isDate, note: isText, at: isTimeOrMissing }),
};
const SETTINGS_SHAPE = {
  festDate: isDate,
  milestones: listOf({ id: isId, name: isText, weight: (value) => value >= 0, targetDate: isDate }),
  categories: (value) => Array.isArray(value) && value.every(isName),
};

// Used for saved data and imported backups. Throws on damage, so bad data never reaches the screens or replaces good data.
function parseData(text) {
  const data = JSON.parse(text);
  if (!Array.isArray(data?.projects)) throw new Error('It has no project list.');
  const settings = { ...structuredClone(DEFAULT_SETTINGS), ...data.settings };
  if (!fits(settings, SETTINGS_SHAPE) || settings.milestones.reduce((sum, { weight }) => sum + weight, 0) !== 100) {
    throw new Error('Its settings are damaged.');
  }
  data.projects.forEach((project, i) => {
    const complete = fits(project, PROJECT_SHAPE)
      && settings.milestones.every(({ id }) => project.milestones.some((milestone) => milestone.id === id));
    if (!complete) throw new Error(`Project ${i + 1} (${project?.title ?? 'no title'}) is damaged.`);
  });
  if (new Set(data.projects.map(({ id }) => id)).size !== data.projects.length) throw new Error('Two projects share an ID.');
  return { projects: data.projects, settings };
}

// Throws on unreadable data: falling back to empty would let the next save erase it.
function loadState() {
  return parseData(localStorage.getItem(STORAGE_KEY) ?? '{"projects":[]}');
}

// Throws if the data is damaged or the browser refuses the write (storage full or disabled); callers must show it.
function saveState(state) {
  const text = JSON.stringify(state);
  parseData(text); // Never save what could not be loaded again.
  localStorage.setItem(STORAGE_KEY, text);
}

// Local calendar date as YYYY-MM-DD; toISOString would give the UTC day.
function today() {
  return new Date().toLocaleDateString('en-CA');
}

function newProject(details, settings) {
  return {
    ...details,
    id: crypto.randomUUID(),
    addedOn: today(),
    lastUpdatedOn: null,
    milestones: settings.milestones.map(({ id }) => ({ id, done: false, doneOn: null })),
    problems: [],
    links: [],
    updates: [],
  };
}

if (typeof module !== 'undefined') module.exports = { STORAGE_KEY, DEFAULT_SETTINGS, parseData, loadState, saveState, newProject };
