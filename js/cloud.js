// Public identifiers, safe in page code: access is decided by the sign-in and firestore.rules.
const FIREBASE = { apiKey: 'AIzaSyBS-OTtT3gXXnV8BReiY3ILoEUVOZgStSM', projectId: 'project-tracker-b65b8' };
// Everyone who signs in shares this one document.
const SHARED_DOCUMENT = 'trackers/shared';
const SESSION_KEY = 'showcase-session';

let session = readSession();
let idToken = null;

function readSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY));
  } catch {
    return null;
  }
}

function saveSession(next) {
  session = next;
  if (next) localStorage.setItem(SESSION_KEY, JSON.stringify(next));
  else localStorage.removeItem(SESSION_KEY);
}

// Errors carry Google's code, for example INVALID_LOGIN_CREDENTIALS or PERMISSION_DENIED, or OFFLINE.
async function callGoogle(url, options) {
  let response;
  let body;
  try {
    response = await fetch(url, { ...options, signal: AbortSignal.timeout(20000) });
    body = await response.json();
  } catch {
    throw Object.assign(new Error('No connection.'), { code: 'OFFLINE' });
  }
  if (response.ok) return body;
  const { message = '', status } = body.error ?? {};
  const isCode = /^[A-Z_]+( :|$)/.test(message);
  throw Object.assign(new Error(message || `Error ${response.status}`), { code: isCode ? message.split(' ')[0] : status });
}

function rememberToken(token, seconds) {
  idToken = { value: token, expires: Date.now() + (Number(seconds) - 60) * 1000 };
}

async function signIn(email, password) {
  const reply = await callGoogle(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${FIREBASE.apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  rememberToken(reply.idToken, reply.expiresIn);
  saveSession({ uid: reply.localId, refreshToken: reply.refreshToken });
}

async function getToken() {
  if (idToken && idToken.expires > Date.now()) return idToken.value;
  const reply = await callGoogle(`https://securetoken.googleapis.com/v1/token?key=${FIREBASE.apiKey}`, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: session.refreshToken }),
  });
  rememberToken(reply.id_token, reply.expires_in);
  // Signed out while waiting: do not bring the session back.
  if (session && reply.refresh_token !== session.refreshToken) saveSession({ ...session, refreshToken: reply.refresh_token });
  return idToken.value;
}

async function callDocument(query, options = {}) {
  const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE.projectId}/databases/(default)/documents/${SHARED_DOCUMENT}${query}`;
  const token = await getToken();
  return callGoogle(url, { ...options, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
}

// All data is one document holding JSON text; returns null when nothing has been saved online yet.
// shortcut: Firestore allows 1 MiB per document, split it per project if the data nears that.
async function readRemote() {
  try {
    const { fields, updateTime } = await callDocument('');
    return { text: fields.data.stringValue, updateTime };
  } catch (error) {
    if (error.code === 'NOT_FOUND') return null;
    throw error;
  }
}

// Refused by the server if another device saved since updateTime.
function writeRemote(text, updateTime) {
  const condition = updateTime ? `updateTime=${encodeURIComponent(updateTime)}` : 'exists=false';
  return callDocument(`?currentDocument.${condition}`, {
    method: 'PATCH',
    body: JSON.stringify({ fields: { data: { stringValue: text } } }),
  });
}
