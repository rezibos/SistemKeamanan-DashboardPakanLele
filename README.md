# 🐟 Smart Feeder — Dashboard Pakan Lele ESP32

Aplikasi web dashboard untuk sistem pemberian pakan otomatis pada kolam budidaya lele menggunakan mikrokontroler ESP32. Dashboard ini memungkinkan pengguna untuk mengontrol, memonitor, dan menjadwalkan pemberian pakan secara real-time.

---

## ✨ Fitur Utama

- **Kontrol Servo Real-time** — Buka/tutup pintu pemberi pakan dengan satu klik
- **Jadwal Otomatis** — Buat jadwal pemberian pakan dengan berbagai opsi aksi
- **Monitoring Status** — Pantau koneksi ESP32, jumlah pakan hari ini, dan jadwal aktif
- **Visualisasi Interaktif** — Animasi servo dan pakan yang jatuh ke kolam
- **Log Aktivitas** — Riwayat lengkap semua aksi dan perubahan sistem
- **Firebase Realtime Database** — Sinkron data jadwal, IP ESP32, status servo, jumlah pakan, dan log aktivitas
- **Responsive Design** — Bekerja optimal di desktop, tablet, dan mobile
- **Status Koneksi Real-time** — Indikator koneksi ESP32 dengan notifikasi toast

---

## 🎨 Tangkapan Layar

![Dashboard Preview](./screenshots/dashboard.png)

---

## 🛠️ Teknologi yang Digunakan

| Teknologi                | Deskripsi                                                    |
| ------------------------ | ------------------------------------------------------------ |
| **HTML5**                | Struktur markup semantic                                     |
| **CSS3**                 | Styling modern dengan gradien, animasi smooth, dan responsif |
| **JavaScript (Vanilla)** | Logic interaktif tanpa framework                             |
| **Firebase Realtime Database** | Database cloud untuk menyimpan dan sinkron data dashboard |
| **ESP32**                | Mikrokontroler IoT untuk kontrol servo                       |
| **Tabler Icons**         | Icon library modern untuk UI                                 |
| **Google Fonts (Inter)** | Typography profesional                                       |

---

## 📋 Persyaratan

- Browser modern (Chrome, Firefox, Safari, Edge)
- ESP32 dengan firmware HTTP server
- Koneksi yang sama pada jaringan WiFi lokal
- IP address ESP32 yang dapat dijangkau
- Project Firebase dengan Realtime Database aktif

---

## 🚀 Cara Menggunakan

### 1. **Setup Awal**

- Nyalakan ESP32 dan pastikan terhubung ke jaringan WiFi
- Catat IP address ESP32 (biasanya di serial monitor)
- Jalankan server lokal dari folder project, contoh: `python3 -m http.server 8000`
- Buka aplikasi di browser: `http://localhost:8000`

### 2. **Setup Firebase**

- Buat project di [Firebase Console](https://console.firebase.google.com/)
- Tambahkan aplikasi **Web app**
- Copy config Firebase ke file `firebase-config.js`
- Aktifkan **Realtime Database**
- Pastikan config di `firebase-config.js` punya `databaseURL`
- Untuk demo lokal, gunakan rules sementara ini:

```js
{
  "rules": {
    "smartFeederDevices": {
      "$deviceId": {
        ".read": true,
        ".write": true
      }
    }
  }
}
```

> Rules di atas hanya untuk demo/pengujian. Untuk produksi, tambahkan Authentication dan batasi akses per user/perangkat.

### 3. **Koneksi dengan ESP32**

- Masukkan IP address ESP32 di field "Koneksi ESP32"
- Klik tombol **"Hubungkan"**
- Tunggu hingga status berubah menjadi **"Online"** ✅

### 4. **Koneksi Firebase**

- Pastikan `firebase-config.js` sudah diisi
- Isi ID perangkat, contoh: `kolam-lele-utama`
- Klik **"Hubungkan"**
- Setelah tersambung, perubahan jadwal/status akan tersimpan otomatis

### 5. **Kontrol Manual**

- **Buka** — Membuka pintu pemberi pakan
- **Tutup** — Menutup pintu pemberi pakan
- **Buka-Tutup** — Membuka lalu menutup otomatis

### 6. **Buat Jadwal Pakan**

- Isi waktu dalam format `HH:MM` (contoh: `07:00`)
- Pilih aksi yang diinginkan:
  - _Buka (Kasih Makan)_ — Hanya membuka pintu
  - _Tutup Saja_ — Hanya menutup pintu
  - _Buka lalu Tutup_ — Memberi makan lalu tutup otomatis
- Klik **"Tambah"** untuk menyimpan jadwal
- Gunakan toggle untuk mengaktifkan/menonaktifkan jadwal
- Klik ikon trash untuk menghapus jadwal

### 7. **Monitor Sistem**

- **Status** — Kondisi servo terkini (BUKA/TUTUP)
- **Jadwal Aktif** — Jumlah jadwal yang sedang aktif
- **Pakan Hari Ini** — Jumlah kali pemberian pakan hari ini
- **Log Aktivitas** — Riwayat lengkap semua event sistem

---

## 📁 Struktur File

```
APLIKASI PAKAN LELE/
├── index.html       # File markup HTML
├── firebase-config.js # Config Firebase Web SDK
├── script.js        # Logika aplikasi JavaScript
├── style.css        # Styling dan animasi
└── README.md        # File dokumentasi ini
```

### Penjelasan File

- **index.html** — Struktur halaman dengan navbar, status bar, card untuk kontrol servo, jadwal, dan log aktivitas
- **firebase-config.js** — Tempat menaruh config Firebase dari Firebase Console
- **script.js** — Handling koneksi ESP32, manajemen jadwal, animasi UI, dan komunikasi HTTP
- **style.css** — Design system lengkap dengan CSS custom properties, animasi smooth, dan responsive grid

---

## 🔌 API Endpoints ESP32

Aplikasi ini berkomunikasi dengan ESP32 melalui endpoint berikut:

| Method   | Endpoint      | Deskripsi                              |
| -------- | ------------- | -------------------------------------- |
| **GET**  | `/status`     | Cek status koneksi ESP32               |
| **GET**  | `/buka`       | Perintah buka pintu servo              |
| **GET**  | `/tutup`      | Perintah tutup pintu servo             |
| **GET**  | `/buka-tutup` | Perintah buka-tutup otomatis           |
| **POST** | `/jadwal`     | Sinkron jadwal ke ESP32 (JSON payload) |

### Contoh Request POST `/jadwal`

```json
[
  { "id": 1, "time": "06:00", "action": "buka-tutup", "active": true },
  { "id": 2, "time": "12:00", "action": "buka-tutup", "active": true },
  { "id": 3, "time": "18:00", "action": "buka-tutup", "active": true }
]
```

---

## 🎯 Data yang Disimpan

Aplikasi menyimpan data di **Firebase Realtime Database** saat config sudah valid. Jika Firebase belum diisi atau internet tidak tersedia, aplikasi tetap menyimpan cadangan di **localStorage browser**.

- Daftar jadwal pemberian pakan
- Setting IP address ESP32
- Status servo terakhir
- Jumlah pemberian pakan hari ini
- Log aktivitas

Path Realtime Database yang digunakan:

- `smartFeederDevices/{deviceId}` untuk data utama dashboard
- `smartFeederDevices/{deviceId}/logs/{pushId}` untuk log aktivitas

---

## 🎨 Desain & UX

- **Desain Modern** — Menggunakan prinsip glasmorphism dan soft UI
- **Animasi Smooth** — Transisi yang halus untuk feedback visual
- **Aksesibilitas** — WCAG-compliant dengan kontras warna yang baik
- **Dark Mode Ready** — Dapat dikembangkan dengan theme switcher

---

## 🔧 Troubleshooting

| Masalah                | Solusi                                                             |
| ---------------------- | ------------------------------------------------------------------ |
| Status tetap "Offline" | Periksa IP address, pastikan ESP32 nyala dan di jaringan yang sama |
| Perintah tidak dikirim | Cek firewall, pastikan port HTTP (80) terbuka di ESP32             |
| Jadwal tidak sinkron   | Hubungkan ulang ke ESP32 setelah menambah jadwal                   |
| Halaman blank/error    | Clear cache browser atau hard refresh (Ctrl+F5)                    |

---

## 📚 Pengembangan Lebih Lanjut

Fitur yang bisa ditambahkan:

- [ ] Dark mode toggle
- [ ] Historical data & analytics
- [ ] Alert/notifikasi suara
- [ ] Multi-device support (sync across devices)
- [ ] Integrasi dengan sensor (suhu, pH air)
- [ ] Monitoring kapan terakhir kali pakan habis
- [ ] Export log ke CSV
- [ ] Authentication & user management

---

## 📄 Lisensi

Proyek ini dibuat untuk keperluan akademik (Teknologi IUS, Semester 4).

---

## 👨‍💻 Author

**Rezi Bossman**  
Repository: [rezibos/SistemKeamanan-DashboardPakanLele](https://github.com/rezibos/SistemKeamanan-DashboardPakanLele)

Dibuat dengan ❤️ untuk budidaya lele yang lebih baik.

---

## 📞 Support

Jika ada pertanyaan atau bug, silakan buka issue di repository GitHub.

---

<div align="center">

**Terima kasih telah menggunakan Smart Feeder Dashboard! 🐟**

</div>
