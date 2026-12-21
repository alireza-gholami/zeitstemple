const STORAGE_KEY = 'stempeluhr_v2';
let state = {
  mode: 'idle',
  lastTimestamp: null,
  workMs: 0,
  pauseMs: 0,
  notified6h: false,
  notified9h: false,
  notified10h: false
};

try {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) state = Object.assign(state, JSON.parse(saved));
} catch (e) {}

function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
}

function startMode(newMode) {
  const now = Date.now();
  if (state.mode === 'work' && state.lastTimestamp) state.workMs += now - state.lastTimestamp;
  else if (state.mode === 'pause' && state.lastTimestamp) state.pauseMs += now - state.lastTimestamp;
  state.mode = newMode;
  state.lastTimestamp = now;
  save();
  updateUI();
}

function resetDay() {
  if (!confirm('Heutigen Arbeitstag wirklich abschließen und auf 00:00 zurücksetzen?')) return;
  state = { mode: 'idle', lastTimestamp: null, workMs: 0, pauseMs: 0, notified6h: false, notified9h: false, notified10h: false };
  save();
  updateUI();
}

function fastForward14Min() {
  if (state.mode === 'idle') {
    alert('Starte zuerst Arbeit oder Pause, um 14 Min. vorzuspringen.');
    return;
  }
  const fifteenMinMs = 14 * 60 * 1000;
  if (state.mode === 'work') state.workMs += fifteenMinMs;
  if (state.mode === 'pause') state.pauseMs += fifteenMinMs;
  save();
  updateUI();
}


function formatTime(ms) {
  const totalSec = Math.floor(ms / 1000);
  const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

async function requestNotifications() {
  if (!('Notification' in window)) {
    alert('Bitte die Seite erst in Safari über "Teilen -> Zum Home-Bildschirm" hinzufügen und über das App-Icon öffnen!');
    return;
  }
  const perm = await Notification.requestPermission();
  if (perm === 'granted') {
    document.getElementById('btnNotify').textContent = '✅ Hinweise aktiv';
    sendNotification('StempelUhr', 'Benachrichtigungen für Pausen & 10h-Limit sind aktiv.');
  } else {
    alert('Bitte erlaube Mitteilungen in den iPhone-Einstellungen für StempelUhr.');
  }
}

function sendNotification(title, body) {
  if ('Notification' in window && Notification.permission === 'granted') {
    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready.then(reg => reg.showNotification(title, { body }));
    } else {
      new Notification(title, { body });
    }
  }
}

function checkRules(curWorkMs, curPauseMs) {
  const workMin = curWorkMs / 60000;
  const pauseMin = curPauseMs / 60000;
  const warnBox = document.getElementById('warningBox');
  const reqPauseEl = document.getElementById('reqPauseDisplay');

  if (workMin >= 540) reqPauseEl.textContent = '45 Min.';
  else if (workMin >= 360) reqPauseEl.textContent = '30 Min.';
  else reqPauseEl.textContent = '0 Min.';

  if (workMin >= 345 && pauseMin < 30 && !state.notified6h) {
    state.notified6h = true; save();
    sendNotification('Pause einlegen! (6h-Regel)', 'In 15 Min. erreichst du 6 Std. Arbeitszeit. Bitte 30 Min. Pause machen.');
  }
  if (workMin >= 525 && pauseMin < 45 && !state.notified9h) {
    state.notified9h = true; save();
    sendNotification('Pause verlängern! (9h-Regel)', 'In 15 Min. erreichst du 9 Std. Arbeitszeit. Insgesamt sind 45 Min. Pause nötig.');
  }
  if (workMin >= 585 && !state.notified10h) {
    state.notified10h = true; save();
    sendNotification('Achtung: 10h-Limit!', 'In 15 Min. erreichst du die gesetzliche Höchstarbeitszeit von 10 Stunden.');
  }

  if (workMin >= 600) {
    warnBox.style.display = 'block';
    warnBox.textContent = '🛑 Maximale Arbeitszeit von 10 Stunden erreicht!';
  } else if (workMin >= 540 && pauseMin < 45) {
    warnBox.style.display = 'block';
    warnBox.textContent = `⚠️ Ab 9 Std. sind 45 Min. Pause Pflicht (aktuell ${Math.floor(pauseMin)} Min.).`;
  } else if (workMin >= 360 && pauseMin < 30) {
    warnBox.style.display = 'block';
    warnBox.textContent = `⚠️ Ab 6 Std. sind 30 Min. Pause Pflicht (aktuell ${Math.floor(pauseMin)} Min.).`;
  } else {
    warnBox.style.display = 'none';
  }
}

function updateUI() {
  const now = Date.now();
  let curWork = state.workMs;
  let curPause = state.pauseMs;
  if (state.mode === 'work' && state.lastTimestamp) curWork += now - state.lastTimestamp;
  if (state.mode === 'pause' && state.lastTimestamp) curPause += now - state.lastTimestamp;

  document.getElementById('workDisplay').textContent = formatTime(curWork);
  document.getElementById('pauseDisplay').textContent = formatTime(curPause);

  const badge = document.getElementById('statusBadge');
  const btnWork = document.getElementById('btnWork');
  const btnPause = document.getElementById('btnPause');

  if (state.mode === 'work') {
    badge.textContent = '● Arbeit läuft';
    badge.className = 'status-badge status-work';
    btnWork.disabled = true;
    btnPause.disabled = false;
  } else if (state.mode === 'pause') {
    badge.textContent = '❚❚ Pause läuft';
    badge.className = 'status-badge status-pause';
    btnWork.disabled = false;
    btnPause.disabled = true;
  } else {
    badge.textContent = 'Bereit zum Stempeln';
    badge.className = 'status-badge';
    btnWork.disabled = false;
    btnPause.disabled = true;
  }
  checkRules(curWork, curPause);
}

document.getElementById('btnWork').addEventListener('click', () => startMode('work'));
document.getElementById('btnPause').addEventListener('click', () => startMode('pause'));
document.getElementById('btnNotify').addEventListener('click', requestNotifications);
document.getElementById('btnReset').addEventListener('click', resetDay);
document.getElementById('btnFastForward').addEventListener('click', fastForward14Min);


const params = new URLSearchParams(window.location.search);
if (params.get('action') === 'work' && state.mode !== 'work') {
  startMode('work');
  window.history.replaceState({}, '', window.location.pathname);
} else if (params.get('action') === 'pause' && state.mode === 'work') {
  startMode('pause');
  window.history.replaceState({}, '', window.location.pathname);
}

if ('Notification' in window && Notification.permission === 'granted') {
  document.getElementById('btnNotify').textContent = '✅ Hinweise aktiv';
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

setInterval(updateUI, 1000);
updateUI();
