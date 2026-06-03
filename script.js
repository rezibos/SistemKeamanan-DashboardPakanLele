/* =============================================
    Dashboard Pakan Lele - ESP32 + Firebase Realtime Database
    script.js
   ============================================= */

/* ===== DATA ===== */
const DEFAULT_SCHEDULES = [
  { id: 1, time: '06:00', action: 'buka-tutup', active: true },
  { id: 2, time: '12:00', action: 'buka-tutup', active: true },
  { id: 3, time: '18:00', action: 'buka-tutup', active: true },
];

const STORAGE_KEY = 'smartFeederState';
const DEVICE_ID_KEY = 'smartFeederDeviceId';
const DEFAULT_DEVICE_ID = 'kolam-lele-utama';

let schedules = [...DEFAULT_SCHEDULES];
let servoOpen = false;
let servoBusy = false;
let feedCount = 0;
let nextId = 4;

let firebaseDb = null;
let firebaseDeviceRef = null;
let firebaseUnsubscribe = null;
let firebaseReady = false;
let isApplyingRemote = false;
let hasLoadedRemoteOnce = false;
let saveTimer = null;

/* ===== HELPERS ===== */
function getIP() { return document.getElementById('esp-ip').value.trim(); }

function normalizeDeviceId(value) {
  const clean = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return clean || DEFAULT_DEVICE_ID;
}

function getFirebaseDeviceId() {
  const input = document.getElementById('firebase-device-id');
  const id = normalizeDeviceId(input ? input.value : localStorage.getItem(DEVICE_ID_KEY));
  if (input && input.value !== id) input.value = id;
  localStorage.setItem(DEVICE_ID_KEY, id);
  return id;
}

function sanitizeSchedule(item, fallbackId) {
  const time = typeof item.time === 'string' && /^([01]?\d|2[0-3]):[0-5]\d$/.test(item.time)
    ? item.time.padStart(5, '0')
    : null;
  const action = ['buka', 'tutup', 'buka-tutup'].includes(item.action) ? item.action : 'buka-tutup';
  if (!time) return null;

  return {
    id: Number.isFinite(Number(item.id)) ? Number(item.id) : fallbackId,
    time,
    action,
    active: item.active !== false,
  };
}

function sanitizeSchedules(value) {
  if (!Array.isArray(value)) return [...DEFAULT_SCHEDULES];
  const cleaned = value
    .map((item, index) => sanitizeSchedule(item || {}, index + 1))
    .filter(Boolean)
    .slice(0, 10);
  return cleaned.length ? cleaned.sort((a, b) => a.time.localeCompare(b.time)) : [];
}

function updateNextId() {
  nextId = schedules.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1;
}

function addLog(msg, type = '', options = {}) {
  const box = document.getElementById('log-box');
  const t = new Date().toTimeString().slice(0, 8);
  const line = document.createElement('div');
  const time = document.createElement('span');
  const text = document.createElement('span');

  line.className = 'log-line';
  time.className = 'log-time';
  time.textContent = t;
  text.className = type ? 'log-' + type : '';
  text.textContent = ' ' + msg;
  line.append(time, text);
  box.insertBefore(line, box.firstChild);
  if (box.children.length > 40) box.removeChild(box.lastChild);

  if (options.remote !== false) saveActivityLog(msg, type);
}

function showToast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = 'toast ' + type;
  const icon = type === 'success' ? 'ti-circle-check' : type === 'error' ? 'ti-alert-circle' : 'ti-info-circle';
  toast.innerHTML = `<i class="ti ${icon}"></i><span>${msg}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.animation = 'slideOut 0.3s ease-in forwards';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

function setDot(state) {
  document.getElementById('conn-dot').className = 'conn-dot ' + state;
  const textEl = document.getElementById('conn-text');
  const textMap = { connected: 'Online', connecting: 'Menghubungkan...', error: 'Offline' };
  textEl.textContent = textMap[state] || 'Offline';
}

function setFirebaseStatus(state, text) {
  const dot = document.getElementById('firebase-dot');
  const label = document.getElementById('firebase-text');
  const textMap = {
    local: 'Mode lokal',
    ready: 'Firebase siap',
    syncing: 'Menyinkronkan...',
    synced: 'Tersimpan di Firebase',
    error: 'Firebase error',
    'not-configured': 'Belum dikonfigurasi',
  };

  if (dot) dot.className = 'firebase-dot ' + state;
  if (label) label.textContent = text || textMap[state] || 'Mode lokal';
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/* ===== LOCAL STORAGE ===== */
function getStatePayload(includeServerTimestamp = false) {
  const payload = {
    espIp: getIP(),
    schedules: schedules.map(item => ({ ...item })),
    servoOpen,
    statusServo: servoOpen ? 'BUKA' : 'TUTUP',
    feedCount,
    updatedAtLocal: new Date().toISOString(),
  };

  if (includeServerTimestamp && window.firebase && firebase.database) {
    payload.updatedAt = firebase.database.ServerValue.TIMESTAMP;
  }

  return payload;
}

function saveLocalState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(getStatePayload(false)));
}

function loadLocalState() {
  const savedDeviceId = localStorage.getItem(DEVICE_ID_KEY);
  const deviceInput = document.getElementById('firebase-device-id');
  if (deviceInput && savedDeviceId) deviceInput.value = normalizeDeviceId(savedDeviceId);

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const state = JSON.parse(raw);

    if (state.espIp) {
      document.getElementById('esp-ip').value = state.espIp;
      document.getElementById('ip-display').textContent = state.espIp;
    }

    schedules = sanitizeSchedules(state.schedules);
    servoOpen = state.servoOpen === true || state.statusServo === 'BUKA';
    feedCount = Number.isFinite(Number(state.feedCount)) ? Number(state.feedCount) : 0;
    updateNextId();
  } catch (error) {
    addLog('Data lokal tidak bisa dibaca, memakai data awal', 'err', { remote: false });
  }
}

function queueStateSave(reason = 'update') {
  if (isApplyingRemote) return;
  saveLocalState();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveStateToFirebase(reason), 500);
}

/* ===== FIREBASE ===== */
function isFirebaseConfigured(config) {
  return Boolean(
    config &&
    config.apiKey &&
    config.projectId &&
    config.databaseURL &&
    !String(config.apiKey).startsWith('ISI_') &&
    !String(config.projectId).startsWith('ISI_')
  );
}

function initializeFirebase() {
  const config = window.SMART_FEEDER_FIREBASE_CONFIG;

  if (!isFirebaseConfigured(config)) {
    firebaseReady = false;
    setFirebaseStatus('not-configured', 'Isi firebase-config.js dulu');
    return false;
  }

  if (!window.firebase || !firebase.database) {
    firebaseReady = false;
    setFirebaseStatus('error', 'SDK Firebase gagal dimuat');
    addLog('SDK Firebase gagal dimuat. Pastikan internet aktif saat membuka dashboard.', 'err', { remote: false });
    return false;
  }

  try {
    if (!firebase.apps.length) firebase.initializeApp(config);
    firebaseDb = firebase.database();
    firebaseReady = true;
    setFirebaseStatus('ready');
    return true;
  } catch (error) {
    firebaseReady = false;
    setFirebaseStatus('error', 'Config Firebase bermasalah');
    addLog('Config Firebase bermasalah: ' + error.message, 'err', { remote: false });
    return false;
  }
}

function connectFirebase() {
  if (!initializeFirebase()) {
    showToast('Isi config Firebase dulu', 'error');
    return false;
  }

  const deviceId = getFirebaseDeviceId();
  firebaseDeviceRef = firebaseDb.ref(`smartFeederDevices/${deviceId}`);
  if (firebaseUnsubscribe) firebaseUnsubscribe();

  setFirebaseStatus('syncing');
  addLog(`Menghubungkan Firebase: ${deviceId}`, '', { remote: false });

  const handleValue = snapshot => {
    if (snapshot.exists()) {
      applyRemoteState(snapshot.val(), { updateIp: false, updateServo: false });
      setFirebaseStatus('synced');
      if (!hasLoadedRemoteOnce) {
        addLog('Data Firebase berhasil dimuat', 'ok', { remote: false });
        hasLoadedRemoteOnce = true;
        saveStateToFirebase('firebase-connect');
      }
    } else {
      saveStateToFirebase('init');
    }
  };
  const handleError = error => {
    setFirebaseStatus('error', 'Gagal membaca Firebase');
    addLog('Gagal membaca Firebase: ' + error.message, 'err', { remote: false });
  };

  firebaseDeviceRef.on('value', handleValue, handleError);
  firebaseUnsubscribe = () => firebaseDeviceRef.off('value', handleValue);

  showToast('Firebase dihubungkan', 'success');
  return true;
}

function applyRemoteState(state, options = {}) {
  const { updateIp = false, updateServo = false } = options;
  isApplyingRemote = true;
  try {
    if (updateIp && state.espIp) {
      document.getElementById('esp-ip').value = state.espIp;
      document.getElementById('ip-display').textContent = state.espIp;
    }

    schedules = sanitizeSchedules(state.schedules);
    feedCount = Number.isFinite(Number(state.feedCount)) ? Number(state.feedCount) : feedCount;
    updateNextId();
    renderSchedules();
    if (updateServo) {
      setServoUI(state.servoOpen === true || state.statusServo === 'BUKA' ? 'open' : 'closed', {
        countFeed: false,
        save: false,
      });
    } else {
      document.getElementById('pakan-count').textContent = feedCount + 'x';
      saveLocalState();
    }
    saveLocalState();
  } finally {
    isApplyingRemote = false;
  }
}

async function saveStateToFirebase(reason = 'update') {
  if (!firebaseReady || !firebaseDeviceRef) return false;

  setFirebaseStatus('syncing');
  try {
    await firebaseDeviceRef.update({
      ...getStatePayload(true),
      lastReason: reason,
    });
    setFirebaseStatus('synced');
    return true;
  } catch (error) {
    setFirebaseStatus('error', 'Gagal menyimpan');
    addLog('Gagal menyimpan ke Firebase: ' + error.message, 'err', { remote: false });
    return false;
  }
}

async function saveNowToFirebase() {
  if (!firebaseDeviceRef && !connectFirebase()) return;
  const ok = await saveStateToFirebase('manual-save');
  showToast(ok ? 'Data tersimpan ke Firebase' : 'Gagal menyimpan ke Firebase', ok ? 'success' : 'error');
}

async function loadLatestFromFirebase() {
  if (!firebaseDeviceRef && !connectFirebase()) return;

  setFirebaseStatus('syncing');
  try {
    const snapshot = await firebaseDeviceRef.get();
    if (snapshot.exists()) {
      applyRemoteState(snapshot.val(), { updateIp: true, updateServo: true });
      setFirebaseStatus('synced');
      showToast('Data Firebase dimuat', 'success');
    } else {
      await saveStateToFirebase('first-load');
      showToast('Data awal dibuat di Firebase', 'success');
    }
  } catch (error) {
    setFirebaseStatus('error', 'Gagal memuat');
    addLog('Gagal memuat Firebase: ' + error.message, 'err', { remote: false });
    showToast('Gagal memuat Firebase', 'error');
  }
}

function saveActivityLog(msg, type = '') {
  if (!firebaseReady || !firebaseDeviceRef) return;

  firebaseDeviceRef.child('logs').push({
    message: msg,
    type,
    createdAt: firebase.database.ServerValue.TIMESTAMP,
    createdAtLocal: new Date().toISOString(),
  }).catch(() => {
    setFirebaseStatus('error', 'Log belum tersimpan');
  });
}

/* ===== SERVO UI ===== */
function updateServoButtons() {
  const openBtn = document.getElementById('btn-open');
  const closeBtn = document.getElementById('btn-close');
  const cycleBtn = document.getElementById('btn-cycle');
  if (!openBtn || !closeBtn || !cycleBtn) return;

  openBtn.disabled = servoBusy || servoOpen;
  closeBtn.disabled = servoBusy || !servoOpen;
  cycleBtn.disabled = servoBusy;
  openBtn.title = servoOpen ? 'Pintu sudah terbuka' : 'Buka pintu';
  closeBtn.title = servoOpen ? 'Tutup pintu' : 'Pintu sudah tertutup';
  cycleBtn.title = servoBusy ? 'Tunggu perintah selesai' : 'Buka lalu tutup otomatis';
}

function setServoUI(state, options = {}) {
  const { countFeed = true, save = true } = options;
  const statusEl = document.getElementById('servo-status');
  const arm = document.getElementById('feeder-arm');
  const pellets = document.getElementById('pellets');
  const label = document.getElementById('tank-label');
  const wasOpen = servoOpen;

  servoOpen = state === 'open';
  statusEl.textContent = servoOpen ? 'BUKA' : 'TUTUP';
  statusEl.className = 'stat-value ' + (servoOpen ? 'open' : 'closed');

  if (servoOpen) {
    arm.classList.add('open');
    pellets.classList.add('falling');
    label.textContent = 'Pintu Terbuka - Pakan Keluar!';
    if (!wasOpen && countFeed) feedCount++;
  } else {
    arm.classList.remove('open');
    pellets.classList.remove('falling');
    label.textContent = 'Pintu Tertutup';
  }

  document.getElementById('pakan-count').textContent = feedCount + 'x';
  updateServoButtons();
  if (save) queueStateSave('servo');
}

/* ===== COMMANDS ===== */
async function sendCmd(cmd) {
  const ip = getIP();
  const isServoCommand = ['buka', 'tutup', 'buka-tutup'].includes(cmd);

  if (isServoCommand && servoBusy) {
    showToast('Tunggu perintah sebelumnya selesai', 'info');
    return;
  }
  if (cmd === 'buka' && servoOpen) {
    addLog('Perintah BUKA diabaikan: pintu sudah terbuka');
    showToast('Pintu sudah terbuka. Tutup dulu sebelum buka lagi.', 'info');
    updateServoButtons();
    return;
  }
  if (cmd === 'tutup' && !servoOpen) {
    addLog('Perintah TUTUP diabaikan: pintu sudah tertutup');
    showToast('Pintu sudah tertutup. Buka dulu sebelum tutup lagi.', 'info');
    updateServoButtons();
    return;
  }

  addLog(`Kirim perintah: ${cmd.toUpperCase()} -> ${ip}`);
  setDot('connecting');
  if (isServoCommand) {
    servoBusy = true;
    updateServoButtons();
  }
  try {
    const res = await fetch(`http://${ip}/${cmd}`, { signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      setDot('connected');
      if (cmd === 'buka') { setServoUI('open'); addLog('Servo BUKA berhasil', 'ok'); showToast('Servo berhasil dibuka!', 'success'); }
      else if (cmd === 'tutup') { setServoUI('closed'); addLog('Servo TUTUP berhasil', 'ok'); showToast('Servo berhasil ditutup!', 'success'); }
      else if (cmd === 'buka-tutup') {
        addLog('Perintah BUKA-TUTUP dikirim', 'ok');
        showToast('Perintah buka-tutup dikirim!', 'success');
        setServoUI('open');
        await delay(1500);
        setServoUI('closed');
      }
    } else {
      setDot('error');
      addLog(`Error: HTTP ${res.status}`, 'err');
      showToast(`HTTP Error: ${res.status}`, 'error');
    }
  } catch (e) {
    setDot('error');
    addLog('Gagal: ESP32 tidak terjangkau (simulasi aktif)', 'err');
    showToast('ESP32 tidak terjangkau', 'error');
    if (cmd === 'buka') setServoUI('open');
    else if (cmd === 'tutup') setServoUI('closed');
    else if (cmd === 'buka-tutup') {
      setServoUI('open');
      await delay(1500);
      setServoUI('closed');
    }
  } finally {
    if (isServoCommand) {
      servoBusy = false;
      updateServoButtons();
    }
  }
}

async function testConnect() {
  const ip = getIP();
  document.getElementById('ip-display').textContent = ip;
  queueStateSave('esp-ip');
  setDot('connecting');
  addLog(`Mencoba koneksi ke http://${ip}...`);
  showToast('Menghubungkan ke ESP32...');
  try {
    const res = await fetch(`http://${ip}/status`, { signal: AbortSignal.timeout(3000) });
    if (res.ok) { setDot('connected'); addLog('Terhubung ke ESP32!', 'ok'); showToast('Terhubung ke ESP32!', 'success'); }
    else { setDot('error'); addLog('ESP32 merespons tapi error', 'err'); showToast('ESP32 error', 'error'); }
  } catch (e) {
    setDot('error');
    addLog('Tidak bisa terhubung - pastikan IP benar & ESP32 nyala', 'err');
    showToast('Gagal terhubung ke ESP32', 'error');
  }
}

/* ===== SCHEDULES ===== */
function renderSchedules() {
  const list = document.getElementById('schedule-list');
  document.getElementById('jadwal-count').textContent = schedules.filter(s => s.active).length;
  if (schedules.length === 0) {
    list.innerHTML = '<div class="empty-state"><i class="ti ti-calendar-x"></i>Belum ada jadwal. Tambahkan di bawah.</div>';
    return;
  }
  list.innerHTML = schedules.map(s => {
    const desc = s.action === 'buka' ? 'Buka pintu' : s.action === 'tutup' ? 'Tutup pintu' : 'Buka -> Tutup otomatis';
    return `
    <div class="schedule-item">
      <span class="schedule-time">${s.time}</span>
      <span class="schedule-desc">${desc}</span>
      <label class="toggle-switch">
        <input type="checkbox" ${s.active ? 'checked' : ''} onchange="toggleSchedule(${s.id})" />
        <span class="toggle-slider"></span>
      </label>
      <span class="badge ${s.active ? 'active' : 'off'}">${s.active ? 'Aktif' : 'Off'}</span>
      <button class="delete-btn" onclick="deleteSchedule(${s.id})" aria-label="Hapus jadwal">
        <i class="ti ti-trash" style="font-size:16px;"></i>
      </button>
    </div>`;
  }).join('');
}

function addSchedule() {
  const timeInput = document.getElementById('inp-time').value.trim();
  const action = document.getElementById('inp-action').value;
  if (!timeInput) {
    showToast('Masukkan waktu jadwal!', 'error');
    return;
  }

  let hour, minute;
  const timeMatch = timeInput.match(/^(\d{1,2})([:.](\d{1,2}))?$/);

  if (!timeMatch) {
    showToast('Format waktu salah! Gunakan format jam:menit (misal: 8:30)', 'error');
    return;
  }

  hour = parseInt(timeMatch[1], 10);
  minute = timeMatch[3] ? parseInt(timeMatch[3], 10) : 0;

  if (hour < 0 || hour > 23) {
    showToast('Jam harus 0-23!', 'error');
    return;
  }
  if (minute < 0 || minute > 59) {
    showToast('Menit harus 0-59!', 'error');
    return;
  }

  const time = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

  schedules.push({ id: nextId++, time, action, active: true });
  schedules.sort((a, b) => a.time.localeCompare(b.time));
  renderSchedules();
  queueStateSave('schedule-added');
  addLog(`Jadwal ditambah: ${time} - ${action}`, 'ok');
  showToast(`Jadwal ${time} ditambahkan`, 'success');
  syncSchedulesToESP();
  document.getElementById('inp-time').value = '';
}

function deleteSchedule(id) {
  schedules = schedules.filter(s => s.id !== id);
  renderSchedules();
  queueStateSave('schedule-deleted');
  addLog('Jadwal dihapus');
  showToast('Jadwal dihapus', 'info');
  syncSchedulesToESP();
}

function toggleSchedule(id) {
  const s = schedules.find(s => s.id === id);
  if (s) {
    s.active = !s.active;
    renderSchedules();
    queueStateSave('schedule-toggled');
    syncSchedulesToESP();
  }
}

async function syncSchedulesToESP() {
  const ip = getIP();
  const payload = schedules.filter(s => s.active);
  try {
    await fetch(`http://${ip}/jadwal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(3000)
    });
    addLog(`${payload.length} jadwal disinkron ke ESP32`, 'ok');
  } catch (e) {
    addLog('Sinkron jadwal gagal - ESP32 tidak terjangkau', 'err');
  }
}

function checkSchedules() {
  const now = new Date();
  const hm = now.toTimeString().slice(0, 5);
  if (now.getSeconds() !== 0) return;
  schedules.forEach(s => {
    if (s.active && s.time === hm) {
      addLog(`Jadwal ${s.time} aktif - kirim: ${s.action}`, 'ok');
      showToast(`Jadwal ${s.time} aktif!`, 'success');
      if (s.action === 'buka-tutup') {
        sendCmd('buka');
        setTimeout(() => sendCmd('tutup'), 3000);
      } else {
        sendCmd(s.action);
      }
    }
  });
}

/* ===== CLOCK ===== */
function updateClock() {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  document.getElementById('clock').textContent = `${h}:${m}`;
  const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  document.getElementById('date-display').textContent = `${days[now.getDay()]}, ${now.getDate()} ${months[now.getMonth()]}`;
}

/* ===== INIT ===== */
loadLocalState();
renderSchedules();
updateClock();
setServoUI(servoOpen ? 'open' : 'closed', { countFeed: false, save: false });
document.getElementById('pakan-count').textContent = feedCount + 'x';
document.getElementById('ip-display').textContent = getIP() || '-';
updateServoButtons();
if (isFirebaseConfigured(window.SMART_FEEDER_FIREBASE_CONFIG)) {
  connectFirebase();
} else {
  setFirebaseStatus('not-configured', 'Isi firebase-config.js dulu');
}
setInterval(updateClock, 1000);
setInterval(checkSchedules, 1000);
