const CDN = "https://www.gstatic.com" + "/firebasejs/10.12.2/";
const { initializeApp } = await import(CDN + "firebase-app.js");
const { getFirestore, doc, setDoc, deleteDoc } = await import(CDN + "firebase-firestore.js");
const { getMessaging, getToken } = await import(CDN + "firebase-messaging.js");



const firebaseConfig = {
  apiKey: "AIzaSyCPlKBDegtq933d8kimnj77f6Sh0QI7G1Q",
  authDomain: "zeiterfassung-74f56.firebaseapp.com",
  projectId: "zeiterfassung-74f56",
  storageBucket: "zeiterfassung-74f56.firebasestorage.app",
  messagingSenderId: "770904285227",
  appId: "1:770904285227:web:fefc66d6ce50e1fe2e0a6e"
};
const VAPID_KEY = "BCpq14jMvFuRAPqY7VmxafnDR4kyi-_QeiQyYE1IczCb1f3Bw6H0hcp6T8_1rdXsOxLn84vAMy_JgR8KHkcCdKc";

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const messaging = getMessaging(app);

const STORAGE_KEY = 'zeiterfassung_fb_v1';
let state = { mode: 'idle', lastTimestamp: null, workMs: 0, pauseMs: 0, fcmToken: null };
try {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) state = Object.assign(state, JSON.parse(saved));
} catch (e) {}

function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
}

function getNextAlarm(workMs, pauseMs) {
  const workMin = workMs / 60000;
  const pauseMin = pauseMs / 60000;
  if (workMin < 345 && pauseMin < 30) {
    return { msLeft: (345 - workMin) * 60000, title: 'Pause einlegen! (6h)', body: 'In 15 Min. sind 6 Std. erreicht – bitte 30 Min. Pause machen.' };
  }
  if (workMin < 525 && pauseMin < 45) {
    return { msLeft: (525 - workMin) * 60000, title: 'Pause verlängern! (9h)', body: 'In 15 Min. sind 9 Std. erreicht – insgesamt 45 Min. Pause nötig.' };
  }
  if (workMin < 585) {
    return { msLeft: (585 - workMin) * 60000, title: 'Achtung: 10h-Limit!', body: 'In 15 Min. erreichst du die Höchstarbeitszeit von 10 Stunden.' };
  }
  return null;
}

async function syncAlarmToFirebase(customMsLeft = null, customTitle = null, customBody = null) {
  if (!state.fcmToken) return;
  const alarmRef = doc(db, "alarms", "user_device");
  if (state.mode !== 'work') {
    await deleteDoc(alarmRef).catch(() => {});
    return;
  }
  const next = customMsLeft ? { msLeft: customMsLeft, title: customTitle, body: customBody } : getNextAlarm(state.workMs, state.pauseMs);
  if (!next) {
    await deleteDoc(alarmRef).catch(() => {});
    return;
  }
  await setDoc(alarmRef, {
    token: state.fcmToken,
    triggerAt: Date.now() + next.msLeft,
    title: next.title,
    body: next.body,
    sent: false
  }).catch(() => {});
}

async function enablePush() {
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      alert('Bitte erlaube Mitteilungen für die App Zeiterfassung.');
      return;
    }
    const reg = await navigator.serviceWorker.register('./firebase-messaging-sw.js');
    const token = await getToken(messaging, { vapidKey: VAPID_KEY, serviceWorkerRegistration: reg });
    if (token) {
      state.fcmToken = token;
      save();
      document.getElementById('btnNotify').textContent = '✅ Push aktiv';
      await syncAlarmToFirebase();
      alert('Push-Benachrichtigungen für den Sperrbildschirm sind verbunden!');
    }
  } catch (err) {
    alert('Fehler beim Aktivieren (App muss über Home-Bildschirm geöffnet sein): ' + err.message);
  }
}

async function startMode(newMode) {
  const now = Date.now();
  if (state.mode === 'work' && state.lastTimestamp) state.workMs += now - state.lastTimestamp;
  else if (state.mode === 'pause' && state.lastTimestamp) state.pauseMs += now - state.lastTimestamp;
  state.mode = newMode;
  state.lastTimestamp = now;
  save();
  updateUI();
  await syncAlarmToFirebase();
}

async function resetDay() {
  if (!confirm('Heutigen Arbeitstag wirklich beenden und auf 00:00 zurücksetzen?')) return;
  state.mode = 'idle'; state.lastTimestamp = null; state.workMs = 0; state.pauseMs = 0;
  save();
  updateUI();
  await syncAlarmToFirebase();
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
  const reqPauseEl = document.getElementById('reqPauseDisplay');
  if (workMin >= 540) reqPauseEl.textContent = '45 Min.';
  else if (workMin >= 360) reqPauseEl.textContent = '30 Min.';
  else reqPauseEl.textContent = '0 Min.';

  const badge = document.getElementById('statusBadge');
  const btnWork = document.getElementById('btnWork');
  const btnPause = document.getElementById('btnPause');
  if (state.mode === 'work') {
    badge.textContent = '● Arbeit läuft';
    badge.className = 'status-badge status-work';
    btnWork.disabled = true; btnPause.disabled = false;
  } else if (state.mode === 'pause') {
    badge.textContent = '❚❚ Pause läuft';
    badge.className = 'status-badge status-pause';
    btnWork.disabled = false; btnPause.disabled = true;
  } else {
    badge.textContent = 'Bereit zum Stempeln';
    badge.className = 'status-badge';
    btnWork.disabled = false; btnPause.disabled = true;
  }
}

document.getElementById('btnWork').addEventListener('click', () => startMode('work'));
document.getElementById('btnPause').addEventListener('click', () => startMode('pause'));
document.getElementById('btnNotify').addEventListener('click', enablePush);
document.getElementById('btnReset').addEventListener('click', resetDay);
document.getElementById('btnDebug').addEventListener('click', async () => {
  if (!state.fcmToken) { alert('Bitte zuerst auf „🔔 Push aktivieren“ tippen!'); return; }
  state.mode = 'work'; state.workMs = (5 * 3600 + 44 * 60) * 1000; state.lastTimestamp = Date.now();
  save(); updateUI();
  await syncAlarmToFirebase(60000, 'Test-Alarm (1 Min.)', 'Sperrbildschirm-Push über Firebase funktioniert!');
  alert('Test-Alarm für in 1 Minute in Firebase gespeichert! Du kannst das Handy jetzt sperren.');
});

if (state.fcmToken) document.getElementById('btnNotify').textContent = '✅ Push aktiv';
setInterval(updateUI, 1000);
updateUI();
