/* =============================================
    Dashboard Pakan Lele — ESP32
    script.js
   ============================================= */

/* ===== DATA ===== */
let schedules = [
  { id: 1, time: '06:00', action: 'buka-tutup', active: true },
  { id: 2, time: '12:00', action: 'buka-tutup', active: true },
  { id: 3, time: '18:00', action: 'buka-tutup', active: true },
];
let servoOpen = false;
let feedCount = 0;
let nextId = 4;

/* ===== HELPERS ===== */
function getIP() { return document.getElementById('esp-ip').value.trim(); }

function addLog(msg, type = '') {
  const box = document.getElementById('log-box');
  const t = new Date().toTimeString().slice(0, 8);
  const line = document.createElement('div');
  line.className = 'log-line';
  line.innerHTML = `<span class="log-time">${t}</span> <span class="${type ? 'log-' + type : ''}">${msg}</span>`;
  box.insertBefore(line, box.firstChild);
  if (box.children.length > 40) box.removeChild(box.lastChild);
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

/* ===== SERVO UI ===== */
function setServoUI(state) {
  const statusEl = document.getElementById('servo-status');
  const arm = document.getElementById('feeder-arm');
  const pellets = document.getElementById('pellets');
  const label = document.getElementById('tank-label');
  servoOpen = state === 'open';
  statusEl.textContent = servoOpen ? 'BUKA' : 'TUTUP';
  statusEl.className = 'stat-value ' + (servoOpen ? 'open' : 'closed');
  if (servoOpen) {
    arm.classList.add('open');
    pellets.classList.add('falling');
    label.textContent = 'Pintu Terbuka — Pakan Keluar!';
    feedCount++;
    document.getElementById('pakan-count').textContent = feedCount + 'x';
  } else {
    arm.classList.remove('open');
    pellets.classList.remove('falling');
    label.textContent = 'Pintu Tertutup';
  }
}

/* ===== COMMANDS ===== */
async function sendCmd(cmd) {
  const ip = getIP();
  addLog(`Kirim perintah: ${cmd.toUpperCase()} → ${ip}`);
  setDot('connecting');
  try {
    const res = await fetch(`http://${ip}/${cmd}`, { signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      setDot('connected');
      if (cmd === 'buka') { setServoUI('open'); addLog('Servo BUKA berhasil', 'ok'); showToast('Servo berhasil dibuka!', 'success'); }
      else if (cmd === 'tutup') { setServoUI('closed'); addLog('Servo TUTUP berhasil', 'ok'); showToast('Servo berhasil ditutup!', 'success'); }
      else if (cmd === 'buka-tutup') {
        addLog('Perintah BUKA-TUTUP dikirim', 'ok');
        showToast('Perintah buka-tutup dikirim!', 'success');
        // Animasi simulasi buka-tutup
        setServoUI('open');
        setTimeout(() => setServoUI('closed'), 1500);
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
      setTimeout(() => setServoUI('closed'), 1500);
    }
  }
}

async function testConnect() {
  const ip = getIP();
  document.getElementById('ip-display').textContent = ip;
  setDot('connecting');
  addLog(`Mencoba koneksi ke http://${ip}...`);
  showToast('Menghubungkan ke ESP32...');
  try {
    const res = await fetch(`http://${ip}/status`, { signal: AbortSignal.timeout(3000) });
    if (res.ok) { setDot('connected'); addLog('Terhubung ke ESP32!', 'ok'); showToast('Terhubung ke ESP32!', 'success'); }
    else { setDot('error'); addLog('ESP32 merespons tapi error', 'err'); showToast('ESP32 error', 'error'); }
  } catch (e) {
    setDot('error');
    addLog('Tidak bisa terhubung — pastikan IP benar & ESP32 nyala', 'err');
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
    const desc = s.action === 'buka' ? 'Buka pintu' : s.action === 'tutup' ? 'Tutup pintu' : 'Buka → Tutup otomatis';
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
  addLog(`Jadwal ditambah: ${time} — ${action}`, 'ok');
  showToast(`Jadwal ${time} ditambahkan`, 'success');
  syncSchedulesToESP();
  document.getElementById('inp-time').value = '';
}

function deleteSchedule(id) {
  schedules = schedules.filter(s => s.id !== id);
  renderSchedules();
  addLog('Jadwal dihapus');
  showToast('Jadwal dihapus', 'info');
  syncSchedulesToESP();
}

function toggleSchedule(id) {
  const s = schedules.find(s => s.id === id);
  if (s) { s.active = !s.active; renderSchedules(); syncSchedulesToESP(); }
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
    addLog('Sinkron jadwal gagal — ESP32 tidak terjangkau', 'err');
  }
}

function checkSchedules() {
  const now = new Date();
  const hm = now.toTimeString().slice(0, 5);
  if (now.getSeconds() !== 0) return;
  schedules.forEach(s => {
    if (s.active && s.time === hm) {
      addLog(`Jadwal ${s.time} aktif — kirim: ${s.action}`, 'ok');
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
renderSchedules();
updateClock();
setInterval(updateClock, 1000);
setInterval(checkSchedules, 1000);
