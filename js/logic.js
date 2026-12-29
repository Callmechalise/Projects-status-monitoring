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

// Links are typed or imported, so anything but http(s), such as javascript:, is refused.
function isWebUrl(url) {
  try {
    return ['http:', 'https:'].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}

if (typeof module !== 'undefined') module.exports = { projectProgress, projectStatus, daysBetween, isWebUrl, dashboardSummary, addCategory };
