// The copy last known to be both online and here; comparing with it shows which side changed.
const SYNCED_KEY = 'showcase-synced';
const syncBox = document.getElementById('sync');

let syncing = false;
let syncAgain = false;
let syncTimer;

function showSync(message) {
  if (syncBox.textContent !== message) syncBox.textContent = message;
}

function loadSynced() {
  const nothing = { projects: [], settings: DEFAULT_SETTINGS };
  // Without local data, an old synced copy would make every project look deleted here.
  if (localStorage.getItem(STORAGE_KEY) === null) return nothing;
  try {
    const { uid, text } = JSON.parse(localStorage.getItem(SYNCED_KEY));
    return uid === session.uid ? parseData(text) : nothing;
  } catch {
    return nothing;
  }
}

function saveSynced(text) {
  localStorage.setItem(SYNCED_KEY, JSON.stringify({ uid: session.uid, text }));
}

function askKeepMine(title) {
  return confirm(`"${title}" was changed on this device and on another one.\n\nOK keeps this device's version. Cancel keeps the other one.`);
}

async function syncOnce(triesLeft) {
  const remote = await readRemote();
  if (!session) return;
  const theirs = remote && parseData(remote.text);
  if (theirs) {
    // Another tab may have saved since this one loaded; its projects would look deleted here.
    state = loadState();
    const merged = mergeData(loadSynced(), state, theirs, askKeepMine);
    if (JSON.stringify(merged) !== JSON.stringify(state)) {
      saveState(merged);
      state = merged;
      redraw();
    }
    saveSynced(JSON.stringify(theirs));
  }
  const text = JSON.stringify(state);
  if (text !== JSON.stringify(theirs)) {
    try {
      await writeRemote(text, remote?.updateTime);
    } catch (error) {
      const overtaken = ['FAILED_PRECONDITION', 'ALREADY_EXISTS', 'ABORTED', 'NOT_FOUND'].includes(error.code);
      if (overtaken && triesLeft) return syncOnce(triesLeft - 1);
      throw error;
    }
    if (!session) return;
    saveSynced(text);
  }
  if (JSON.stringify(state) !== text) syncAgain = true;
}

async function sync() {
  if (!session || !state) return;
  if (syncing) {
    syncAgain = true;
    return;
  }
  syncing = true;
  try {
    do {
      syncAgain = false;
      await syncOnce(3);
    } while (syncAgain && session);
    showSync('Synced');
  } catch (error) {
    if (['TOKEN_EXPIRED', 'INVALID_REFRESH_TOKEN', 'USER_DISABLED', 'USER_NOT_FOUND'].includes(error.code)) {
      saveSession(null);
      render();
      showError('Your sign-in has ended. Sign in again; your changes are still on this device.');
    } else if (error.code === 'OFFLINE') {
      showSync('Offline, saved on this device');
    } else if (error.code === 'PERMISSION_DENIED') {
      showSync('Not synced: the database refused access');
    } else {
      showSync(`Not synced: ${error.message}`);
    }
  } finally {
    syncing = false;
  }
}

function scheduleSync() {
  showSync('Saving online...');
  clearTimeout(syncTimer);
  syncTimer = setTimeout(sync, 500);
}

// Both keys go together: an old synced copy beside new data makes the missing projects look deleted.
function dropLocalData() {
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(SYNCED_KEY);
}

async function signOut() {
  await sync();
  if (!session) return;
  const unsynced = !state || JSON.stringify(loadSynced()) !== JSON.stringify(state);
  const warning = unsynced ? 'Some changes on this device are NOT online yet and will be lost.\n\n' : '';
  if (!confirm(`${warning}Sign out and remove the project data from this device?`)) return;
  // Session first: other tabs then stop syncing before the data goes.
  saveSession(null);
  idToken = null;
  dropLocalData();
  location.reload();
}

document.getElementById('sign-out').addEventListener('click', signOut);
addEventListener('online', sync);
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
setInterval(() => { if (!document.hidden) sync(); }, 60000);

// Signed in or out in another tab. A renewed token also changes this key, but keeps both values.
addEventListener('storage', (event) => {
  if (event.key === SESSION_KEY && (event.newValue === null || event.oldValue === null)) location.reload();
});

sync();
