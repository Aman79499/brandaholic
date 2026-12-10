/*****************************************************************
 * BRANDAHOLIC STORE CHECKLIST — PHONE APP (app.js)
 * Ctrl+F anchors: CONFIG | API | SPLASH | LOGIN | INSTALL | MAIN
 *                 MY TASKS | PHOTO | ADMIN | CHANGE PIN | HELPERS
 *****************************************************************/

// ===================== CONFIG =====================
const API_URL = 'https://script.google.com/macros/s/AKfycbzYBZjJxMlBwktgEW1mnYmgn2af7Eu6eSDoR-pEv8VP42Vpj9IMkLI5Y_vFs0hKJmto/exec';   // <-- your Apps Script /exec link
const SESSION_HOURS = 6;
// =================== CONFIG END ===================

const $ = (id) => document.getElementById(id);
const state = { token: '', name: '', role: '', section: 'Open', tasks: [], admin: null, adminSec: 'All', adminStaff: '', view: 'mine', pending: null };

// ===================== API =====================
async function api(action, data) {
  if (API_URL.indexOf('PASTE_') === 0) throw new Error('Set API_URL in app.js first.');
  let res;
  try {
    res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },   // no CORS pre-flight
      body: JSON.stringify(Object.assign({ action: action, token: state.token }, data || {}))
    });
  } catch (e) { throw new Error('Server not reachable. Check internet.'); }
  let out;
  try { out = await res.json(); } catch (e) { throw new Error('Server not reachable (bad reply).'); }
  if (!out.ok) {
    if (out.error === 'SESSION_EXPIRED') { logout(true); throw new Error('Session expired. Please log in again.'); }
    throw new Error(out.error || 'Something went wrong.');
  }
  return out;
}
// =================== API END ===================


// ===================== SPLASH =====================
function runSplash() {
  const word = 'BRANDAHOLIC';
  $('splashWord').innerHTML = word.split('').map((c, i) => `<span style="animation-delay:${i * 0.11}s">${c}</span>`).join('');
  setTimeout(() => { $('splash').classList.add('fade'); }, 2100);
  setTimeout(() => { $('splash').classList.add('hidden'); }, 2600);
}
// =================== SPLASH END ===================


// ===================== LOGIN =====================
function saveSession() {
  localStorage.setItem('bc_sess', JSON.stringify({ token: state.token, name: state.name, role: state.role, exp: Date.now() + SESSION_HOURS * 3600e3 }));
}
function loadSession() {
  try {
    const s = JSON.parse(localStorage.getItem('bc_sess') || 'null');
    if (s && s.exp > Date.now()) { state.token = s.token; state.name = s.name; state.role = s.role; return true; }
  } catch (e) {}
  return false;
}

async function showLogin() {
  $('mainView').classList.add('hidden');
  $('loginView').classList.remove('hidden');
  $('loginMsg').textContent = '';
  $('loginMsg').className = 'msg';
  try {
    const r = await api('staffList');
    const last = localStorage.getItem('bc_lastName') || '';
    $('loginName').innerHTML = '<option value="">Select your name</option>' +
      r.names.map(n => `<option ${n === last ? 'selected' : ''}>${esc(n)}</option>`).join('');
  } catch (e) {
    $('loginName').innerHTML = '<option value="">—</option>';
    $('loginMsg').textContent = e.message;
  }
}

async function doLogin() {
  const name = $('loginName').value, pin = $('loginPin').value.trim();
  if (!name || !pin) { $('loginMsg').textContent = 'Select your name and enter your PIN.'; return; }
  $('loginBtn').disabled = true;
  try {
    const r = await api('login', { name: name, pin: pin });
    state.token = r.token; state.name = r.name; state.role = r.role;
    localStorage.setItem('bc_lastName', r.name);
    saveSession();
    $('loginPin').value = '';
    startMain();
  } catch (e) {
    $('loginMsg').textContent = e.message;
  } finally { $('loginBtn').disabled = false; }
}

function logout(silent) {
  const t = state.token;
  state.token = ''; localStorage.removeItem('bc_sess');
  if (t && !silent) fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'logout', token: t }) }).catch(() => {});
  hideMenu();
  showLogin();
}
// =================== LOGIN END ===================


// ===================== INSTALL =====================
let installEvt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); installEvt = e;
  $('installBtn').classList.remove('hidden'); $('menuInstall').classList.remove('hidden');
});
window.addEventListener('appinstalled', () => {
  installEvt = null; $('installBtn').classList.add('hidden'); $('menuInstall').classList.add('hidden');
  toast('App installed ✓');
});
async function doInstall() {
  hideMenu();
  if (!installEvt) { toast('Use the browser menu ⋮ → Install app'); return; }
  installEvt.prompt();
  await installEvt.userChoice; installEvt = null;
  $('installBtn').classList.add('hidden'); $('menuInstall').classList.add('hidden');
}
function iosHint() {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (ios && !standalone) $('iosHint').classList.remove('hidden');
}
// =================== INSTALL END ===================


// ===================== MAIN =====================
function startMain() {
  $('loginView').classList.add('hidden');
  $('mainView').classList.remove('hidden');
  $('adminTabBtn').classList.toggle('hidden', state.role !== 'Admin');
  switchView(state.role === 'Admin' ? 'admin' : 'mine');
}

function switchView(v) {
  state.view = v;
  document.querySelectorAll('#roleTabs button').forEach(b => b.classList.toggle('active', b.dataset.view === v));
  $('mineView').classList.toggle('hidden', v !== 'mine');
  $('adminView').classList.toggle('hidden', v !== 'admin');
  refresh();
}

function refresh() { return state.view === 'admin' ? loadAdmin() : loadMine(); }

function hideMenu() { $('menu').classList.add('hidden'); }
// =================== MAIN END ===================


// ===================== MY TASKS =====================
async function loadMine(quiet) {
  if (!quiet) busy('Loading tasks…');
  try {
    const r = await api('myTasks');
    state.tasks = r.tasks;
    $('topSub').textContent = `${r.name} · ${fmtDate(r.date)}`;
    renderMine();
  } catch (e) { toast(e.message, true); }
  finally { busy(false); }
}

function renderMine() {
  const list = state.tasks.filter(t => t.section === state.section);
  const finished = list.filter(t => t.status === 'Done' || t.status === 'Late').length;
  const pct = list.length ? Math.round(finished * 100 / list.length) : 0;
  $('mineProgress').innerHTML = list.length ? `${finished} of ${list.length} done<div class="bar"><i style="width:${pct}%"></i></div>` : '';
  $('mineList').innerHTML = list.length ? list.map(t => taskCard(t, true)).join('')
    : `<div class="empty">No ${state.section === 'Open' ? 'store open' : 'closing'} tasks for you today.</div>`;
}

function taskCard(t, canAct) {
  const done = t.status === 'Done' || t.status === 'Late';
  const finalState = t.status === 'Not Done';
  const meta = [t.deadline ? '⏰ ' + t.deadline : 'No deadline', '👤 ' + t.doers].join(' · ');
  let photos = '';
  if (t.photoRule !== 'None') {
    const before = t.photoRule === 'Both' ? photoBox('Before', t.beforeThumb, t.beforeUrl, t.beforeTime, t.beforeBy, t) : '';
    photos = `<div class="photos">${before}${photoBox('After', t.afterThumb, t.afterUrl, t.afterTime, t.afterBy, t)}</div>`;
  } else if (done) {
    photos = `<div class="card-meta">✔ Marked done ${esc(t.afterTime)} by ${esc(t.afterBy)}</div>`;
  }
  let actions = '';
  if (canAct && !done && !finalState) {
    let btn;
    if (t.photoRule === 'Both' && !t.started) btn = `<button class="btn gold" data-act="before" data-id="${t.logId}">📷 Before photo</button>`;
    else if (t.photoRule === 'None') btn = `<button class="btn gold" data-act="done" data-id="${t.logId}">✔ Mark as done</button>`;
    else btn = `<button class="btn gold" data-act="after" data-id="${t.logId}">📷 After photo (work done)</button>`;
    actions = `<div class="remarks"><input placeholder="Remarks (optional)" id="rm_${t.logId}" maxlength="300"></div><div class="actions">${btn}</div>`;
  }
  const rem = t.remarks ? `<div class="remarks">💬 ${esc(t.remarks)}</div>` : '';
  return `<div class="card">
    <div class="card-head"><div><div class="card-title">${esc(t.task)}</div><div class="card-meta">${esc(meta)}</div></div>
    <span class="badge b-${t.status.replace(/\s/g, '')}">${esc(t.status)}</span></div>
    ${photos}${rem}${actions}</div>`;
}

function photoBox(label, thumb, url, time, by, t) {
  if (!url) return `<div class="ph"><div class="ph-empty">No ${label.toLowerCase()} photo</div><div class="cap">${label}</div></div>`;
  const cap = `${label} · ${time || ''} · ${by || ''}`;
  return `<div class="ph"><img src="${esc(thumb)}" loading="lazy" data-url="${esc(url)}" data-full="${esc(thumb.replace(/sz=w\d+/, 'sz=w1600'))}" data-cap="${esc(t.task + ' — ' + cap)}">
    <div class="cap">${esc(cap)}</div></div>`;
}

async function taskAction(kind, logId) {
  const t = state.tasks.find(x => x.logId === logId);
  if (!t) return;
  const remarks = ($('rm_' + logId) || {}).value || '';
  if (kind === 'done') {
    if (!confirm(`Mark "${t.task}" as done?`)) return;
    return upload(t, 'done', null, remarks);
  }
  state.pending = { t: t, kind: kind, remarks: remarks };
  $('camera').value = '';
  $('camera').click();
}
// =================== MY TASKS END ===================


// ===================== PHOTO =====================
async function onPhotoPicked(e) {
  const file = e.target.files && e.target.files[0];
  const p = state.pending; state.pending = null;
  if (!file || !p) return;
  busy('Preparing photo…');
  try {
    const dataUrl = await stampPhoto(file, p.t.task, p.kind === 'before' ? 'BEFORE' : 'AFTER');
    await upload(p.t, p.kind, dataUrl, p.remarks);
  } catch (err) { busy(false); toast(err.message || 'Photo failed. Try again.', true); }
}

/** Resize to max 1280px and stamp task, staff name, date & time on the photo. */
function stampPhoto(file, task, tag) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 1280;
      let w = img.naturalWidth, h = img.naturalHeight;
      const k = Math.min(1, max / Math.max(w, h)); w = Math.round(w * k); h = Math.round(h * k);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0, w, h);
      const fs = Math.max(16, Math.round(w / 34));
      const lines = [`${tag} · ${task}`, `${state.name} · ${new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`, 'BRANDAHOLIC'];
      const pad = Math.round(fs * 0.6), bh = lines.length * fs * 1.3 + pad * 2;
      g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, h - bh, w, bh);
      g.font = `bold ${fs}px Arial`; g.textBaseline = 'top';
      lines.forEach((ln, i) => { g.fillStyle = i === 2 ? '#f5b342' : '#ffffff'; g.fillText(ln, pad, h - bh + pad + i * fs * 1.3, w - pad * 2); });
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read the photo.')); };
    img.src = url;
  });
}

async function upload(t, kind, dataUrl, remarks) {
  busy(kind === 'done' ? 'Saving…' : 'Uploading photo…');
  try {
    const r = await api('upload', { logId: t.logId, kind: kind, image: dataUrl, remarks: remarks });
    const i = state.tasks.findIndex(x => x.logId === t.logId);
    if (i >= 0) state.tasks[i] = r.task;
    renderMine();
    toast(kind === 'before' ? 'Before photo saved. Do the work, then add the after photo.' : `Saved ✓ (${r.task.status})`);
  } catch (e) { toast(e.message, true); }
  finally { busy(false); }
}
// =================== PHOTO END ===================


// ===================== ADMIN =====================
async function loadAdmin() {
  busy('Loading…');
  try {
    const r = await api('adminView', { date: $('adminDate').value || '' });
    state.admin = r;
    if (!$('adminDate').value) $('adminDate').value = r.date;
    $('adminDate').max = r.today;
    $('topSub').textContent = `${r.name} (Admin) · ${fmtDate(r.date)}`;
    // admin may also be a doer: keep "My tasks" in sync for today
    if (r.date === r.today) state.tasks = r.tasks.filter(t => t.doers.split(/[,\/]/).map(x => x.trim().toLowerCase()).includes(state.name.toLowerCase()));
    renderAdmin();
  } catch (e) { toast(e.message, true); }
  finally { busy(false); }
}

function renderAdmin() {
  const r = state.admin; if (!r) return;
  const s = r.summary;
  const box = (n, l, c) => `<div class="sum"><b style="color:${c}">${n}</b><span>${l}</span></div>`;
  $('adminSummary').innerHTML = box(s.done, 'Done', 'var(--done)') + box(s.late, 'Late', 'var(--late)') + box(s.inProgress, 'In progress', 'var(--prog)')
    + box(s.pending, 'Pending', 'var(--muted)') + box(s.overdue, 'Overdue', 'var(--over)') + box(s.notDone, 'Not done', 'var(--notdone)');
  $('adminStaff').innerHTML = r.staff.length ? `<table><thead><tr><th>Staff</th><th>Total</th><th>Done</th><th>Late</th><th>Pend.</th><th>Over.</th><th>Not</th></tr></thead><tbody>` +
    r.staff.map(x => `<tr data-staff="${esc(x.name)}" class="${x.name === state.adminStaff ? 'sel' : ''}"><td>${esc(x.name)}</td><td>${x.total}</td><td>${x.done}</td><td>${x.late}</td><td>${x.pending + x.inProgress}</td><td>${x.overdue}</td><td>${x.notDone}</td></tr>`).join('') +
    '</tbody></table>' : '';
  let list = r.tasks;
  if (state.adminSec !== 'All') list = list.filter(t => t.section === state.adminSec);
  if (state.adminStaff) list = list.filter(t => t.doers.split(/[,\/]/).map(x => x.trim().toLowerCase()).includes(state.adminStaff.toLowerCase()));
  $('adminFilterNote').classList.toggle('hidden', !state.adminStaff);
  $('adminFilterNote').innerHTML = state.adminStaff ? `Showing tasks of <b>${esc(state.adminStaff)}</b> <button id="clearStaff">show all</button>` : '';
  $('adminList').innerHTML = list.length ? list.map(t => taskCard(t, false)).join('') : '<div class="empty">No tasks for this date.</div>';
}
// =================== ADMIN END ===================


// ===================== CHANGE PIN =====================
function openPin() {
  hideMenu();
  ['oldPin', 'newPin', 'newPin2'].forEach(id => $(id).value = '');
  $('pinMsg').textContent = ''; $('pinMsg').className = 'msg';
  $('pinModal').classList.remove('hidden');
  $('oldPin').focus();
}
async function savePin() {
  const o = $('oldPin').value.trim(), n = $('newPin').value.trim(), n2 = $('newPin2').value.trim();
  const m = $('pinMsg'); m.className = 'msg';
  if (!o || !n) { m.textContent = 'Fill all boxes.'; return; }
  if (!/^\d{4,6}$/.test(n)) { m.textContent = 'New PIN must be 4 to 6 digits.'; return; }
  if (n !== n2) { m.textContent = 'New PIN and confirm PIN do not match.'; return; }
  $('pinSave').disabled = true;
  try {
    const r = await api('changePin', { oldPin: o, newPin: n });
    m.className = 'msg ok'; m.textContent = r.msg;
    setTimeout(() => $('pinModal').classList.add('hidden'), 1400);
  } catch (e) { m.textContent = e.message; }
  finally { $('pinSave').disabled = false; }
}
// =================== CHANGE PIN END ===================


// ===================== HELPERS =====================
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function fmtDate(d) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); if (!m) return d || '';
  return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
}
function busy(text) {
  if (text === false) { $('busy').classList.add('hidden'); return; }
  $('busyText').textContent = text; $('busy').classList.remove('hidden');
}
let toastT;
function toast(msg, err) {
  const t = $('toast'); t.textContent = msg; t.className = 'toast' + (err ? ' err' : '');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 3500);
}
// =================== HELPERS END ===================


// ===================== EVENTS + START =====================
$('loginBtn').onclick = doLogin;
$('loginPin').addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
$('installBtn').onclick = doInstall;
$('menuInstall').onclick = doInstall;
$('refreshBtn').onclick = () => refresh();
$('menuBtn').onclick = (e) => { e.stopPropagation(); $('menu').classList.toggle('hidden'); };
document.addEventListener('click', (e) => { if (!$('menu').contains(e.target)) hideMenu(); });
$('menuPin').onclick = openPin;
$('menuLogout').onclick = () => { if (confirm('Log out?')) logout(); };
$('pinCancel').onclick = () => $('pinModal').classList.add('hidden');
$('pinSave').onclick = savePin;
$('camera').addEventListener('change', onPhotoPicked);
document.querySelectorAll('#roleTabs button').forEach(b => b.onclick = () => switchView(b.dataset.view));
document.querySelectorAll('#sectionSeg button').forEach(b => b.onclick = () => {
  state.section = b.dataset.sec;
  document.querySelectorAll('#sectionSeg button').forEach(x => x.classList.toggle('active', x === b));
  renderMine();
});
document.querySelectorAll('#adminSeg button').forEach(b => b.onclick = () => {
  state.adminSec = b.dataset.sec;
  document.querySelectorAll('#adminSeg button').forEach(x => x.classList.toggle('active', x === b));
  renderAdmin();
});
$('adminDate').onchange = () => { state.adminStaff = ''; loadAdmin(); };
$('adminToday').onclick = () => { $('adminDate').value = ''; state.adminStaff = ''; loadAdmin(); };
$('mineList').addEventListener('click', e => {
  const b = e.target.closest('button[data-act]'); if (b) taskAction(b.dataset.act, b.dataset.id);
});
document.addEventListener('click', e => {
  const img = e.target.closest('.ph img');
  if (img) { $('viewerImg').src = img.dataset.full; $('viewerCap').textContent = img.dataset.cap; $('viewer').classList.remove('hidden'); return; }
  const tr = e.target.closest('#adminStaff tr[data-staff]');
  if (tr) { state.adminStaff = state.adminStaff === tr.dataset.staff ? '' : tr.dataset.staff; renderAdmin(); return; }
  if (e.target.id === 'clearStaff') { state.adminStaff = ''; renderAdmin(); }
});
// thumbnail blocked (e.g. Drive sharing policy) -> show a link instead
document.addEventListener('error', e => {
  const img = e.target;
  if (img.tagName === 'IMG' && img.dataset.url) {
    const d = document.createElement('div'); d.className = 'ph-empty';
    d.innerHTML = `<a href="${esc(img.dataset.url)}" target="_blank" rel="noopener">View photo</a>`;
    img.replaceWith(d);
  }
}, true);
$('viewer').onclick = () => $('viewer').classList.add('hidden');
document.addEventListener('visibilitychange', () => { if (!document.hidden && state.token && !$('mainView').classList.contains('hidden')) refresh(); });

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

runSplash();
iosHint();
setTimeout(() => { if (loadSession()) startMain(); else showLogin(); }, 2300);
