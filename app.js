const STORAGE_KEY = 'stempeluhr_v3';
let state = {
  mode: 'idle',
  lastTimestamp: null,
  workMs: 0,
  pauseMs: 0
};

try {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) state = Object.assign(state, JSON.parse(saved));
} catch (e) {}

function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
}

function getMinutesToNextAlarm(workMs, pauseMs) {
  const workMin = workMs / 60000;
  const pauseMin = pauseMs / 60000;

  // 1. Ziel: 5h 45m (345 Min), falls noch keine 30 Min Pause gemacht wurden
  if (workMin < 345 && pauseMin < 30) return Math.max(1, Math.round(345 - workMin));
  // 2. Ziel: 8h 45m (525 Min), falls noch keine 45 Min Pause gemacht wurden
  if (workMin < 525 && pauseMin < 45) return Math.max(1, Math.round(525 - workMin));
  // 3. Ziel: 9h 45m (585 Min) vor dem 10h-Limit
  if (workMin < 585) return Math.max(1, Math.round(585 - workMin));
  return 0;
}

function triggerShortcut(name, inputText = '') {
  let url = `shortcuts://run-shortcut?name=${encodeURIComponent(name)}`;
  if (inputText) url += `&input=text&text=${encodeURIComponent(inputText)}`;
  window.location.href = url;
}

function startMode(newMode) {
  const now = Date.now();
  if (state.mode === 'work' && state.lastTimestamp) state.workMs += now - state.lastTimestamp;
  else if (state.mode === 'pause' && state.lastTimestamp) state.pauseMs += now - state.lastTimestamp;

  state.mode = newMode;
  state.lastTimestamp = now;
  save();
  updateUI();

  if (newMode === 'work') {
    const mins = getMinutesToNextAlarm(state.workMs, state.pauseMs);
    if (mins > 0) triggerShortcut('StempelTimerStart', String(mins));
  } else if (newMode === 'pause') {
    triggerShortcut('StempelTimerStop');
  }
}

function resetDay() {
  if (!confirm('Heutigen Arbeitstag wirklich abschließen und auf 00:00 zurücksetzen?')) return;
  state = { mode: 'idle', lastTimestamp: null, workMs: 0, pauseMs: 0 };
  save();
  updateUI();
  triggerShortcut('StempelTimerStop');
}

function formatTime(ms) {
  const totalSec = Math.floor(ms / 1000);
  const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function updateUI() {
  const now = Date.now();
  let curWork = state.workMs;
  let curPause = state.pauseMs;
  if (state.mode === 'work' && state.lastTimestamp) curWork += now - state.lastTimestamp;
  if (state.mode === 'pause' && state.lastTimestamp) curPause += now - state.lastTimestamp;

  document.getElementById('workDisplay').textContent = formatTime(curWork);
  document.getElementById('pauseDisplay').textContent = formatTime(curPause);

  const workMin = curWork / 60000;
  const pauseMin = curPause / 60000;
  const reqPauseEl = document.getElementById('reqPauseDisplay');
  if (workMin >= 540) reqPauseEl.textContent = '45 Min.';
  else if (workMin >= 360) reqPauseEl.textContent = '30 Min.';
  else reqPauseEl.textContent = '0 Min.';

  const badge = document.getElementById('statusBadge');
  const btnWork = document.getElementById('btnWork');
  const btnPause = document.getElementById('btnPause');

  if (state.mode === 'work') {
    const minsLeft = getMinutesToNextAlarm(curWork, curPause);
    badge.textContent = minsLeft > 0 ? `● Arbeit (Timer: ${minsLeft} Min.)` : '● Arbeit läuft';
    badge.className = 'status-badge status-work';
    btnWork.disabled = true;
    btnPause.disabled = false;
  } else if (state.mode === 'pause') {
    badge.textContent = '❚❚ Pause (Timer gestoppt)';
    badge.className = 'status-badge status-pause';
    btnWork.disabled = false;
    btnPause.disabled = true;
  } else {
    badge.textContent = 'Bereit zum Stempeln';
    badge.className = 'status-badge';
    btnWork.disabled = false;
    btnPause.disabled = true;
  }
}

let debugStep = 0;
function jumpToTestTime() {
  const targets = [
    (5 * 3600 + 44 * 60) * 1000, // 05:44 -> 1 Min Timer
    (8 * 3600 + 44 * 60) * 1000, // 08:44 -> 1 Min Timer
    (9 * 3600 + 44 * 60) * 1000  // 09:44 -> 1 Min Timer
  ];
  state.workMs = targets[debugStep % targets.length];
  state.mode = 'work';
  state.lastTimestamp = Date.now();
  debugStep++;
  save();
  updateUI();
  triggerShortcut('StempelTimerStart', '1');
}

document.getElementById('btnWork').addEventListener('click', () => startMode('work'));
document.getElementById('btnPause').addEventListener('click', () => startMode('pause'));
document.getElementById('btnReset').addEventListener('click', resetDay);
if (document.getElementById('btnDebug')) {
  document.getElementById('btnDebug').addEventListener('click', jumpToTestTime);
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

setInterval(updateUI, 1000);
updateUI();
