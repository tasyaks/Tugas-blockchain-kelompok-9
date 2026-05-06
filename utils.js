/* ═══════════════════════════════════════════════════════
   utils.js — Utility & Helper Functions
   SertifikatChain Land Registry dApp
   Kelompok 9 — Teknologi Blockchain Kelas C
   Institut Teknologi PLN — 2025
═══════════════════════════════════════════════════════ */

'use strict';

/* ─── NAVIGATION ─────────────────────────────────────── */

/**
 * Menampilkan halaman (tab) yang dipilih dan menyembunyikan sisanya.
 * @param {string} page - ID halaman: 'home' | 'dashboard' | 'register' | 'verify' | 'transfer'
 */
function showPage(page) {
  // Sembunyikan semua halaman
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));

  // Hapus active state di semua nav button
  document.querySelectorAll('.nav-links button').forEach(b => b.classList.remove('active'));

  // Tampilkan halaman yang dipilih
  const target = document.getElementById('page-' + page);
  if (target) target.classList.add('active');

  // Tandai nav button yang aktif
  const navBtn = document.getElementById('nav-' + page);
  if (navBtn) navBtn.classList.add('active');

  // Refresh data dashboard saat masuk ke halaman tersebut
  if (page === 'dashboard') refreshDashboard();

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ─── TOAST NOTIFICATIONS ────────────────────────────── */

/**
 * Menampilkan notifikasi toast di pojok kanan atas.
 * @param {string} msg   - Pesan yang ditampilkan
 * @param {string} type  - 'info' | 'success' | 'error'
 */
function toast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  container.appendChild(el);

  // Hapus elemen setelah animasi selesai (4.2 detik)
  setTimeout(() => el.remove(), 4200);
}

/* ─── STRING & ADDRESS FORMATTING ────────────────────── */

/**
 * Mempersingkat alamat Ethereum untuk tampilan.
 * Contoh: 0x1234...abcd
 * @param {string} addr - Alamat Ethereum lengkap
 * @returns {string}
 */
function shortAddr(addr) {
  if (!addr) return '—';
  return addr.slice(0, 6) + '...' + addr.slice(-4);
}

/**
 * Mengubah Unix timestamp menjadi format tanggal Bahasa Indonesia.
 * @param {BigInt|number} ts - Unix timestamp
 * @returns {string}
 */
function formatTimestamp(ts) {
  if (!ts || ts === 0n) return '—';
  const d = new Date(Number(ts) * 1000);
  return d.toLocaleDateString('id-ID', {
    year:   'numeric',
    month:  'long',
    day:    'numeric',
    hour:   '2-digit',
    minute: '2-digit',
  });
}

/**
 * Menghasilkan URL Etherscan Sepolia untuk sebuah transaksi.
 * @param {string} txHash - Hash transaksi
 * @returns {string}
 */
function etherscanLink(txHash) {
  return `https://sepolia.etherscan.io/tx/${txHash}`;
}

/* ─── UI STATE HELPERS ───────────────────────────────── */

/**
 * Mengubah tombol menjadi mode loading (spinner) atau kembali normal.
 * @param {string}  btnId   - ID elemen tombol
 * @param {boolean} loading - true = tampilkan spinner, false = kembalikan teks asli
 */
function setLoading(btnId, loading) {
  const btn = document.getElementById(btnId);
  if (!btn) return;

  if (loading) {
    // Simpan teks asli sebelum diubah
    btn.dataset.orig = btn.innerHTML;
    btn.innerHTML    = '<span class="spinner"></span> Memproses...';
    btn.disabled     = true;
  } else {
    // Kembalikan teks asli
    btn.innerHTML = btn.dataset.orig || btn.innerHTML;
    btn.disabled  = false;
  }
}

/**
 * Menambahkan entri baru ke log aktivitas di halaman Dashboard.
 * @param {string} icon  - Emoji ikon
 * @param {string} title - Judul aktivitas
 * @param {string} sub   - Deskripsi singkat
 */
function addActivity(icon, title, sub) {
  const log  = document.getElementById('activity-log');
  if (!log) return;

  const time = new Date().toLocaleTimeString('id-ID');
  const item = document.createElement('div');
  item.className = 'history-item';
  item.innerHTML = `
    <div class="h-icon">${icon}</div>
    <div class="h-body">
      <div class="h-title">${title}</div>
      <div class="h-sub">${sub}</div>
    </div>
    <div class="h-time">${time}</div>
  `;

  // Sisipkan di paling atas log (terbaru di atas)
  log.insertBefore(item, log.firstChild);
}

/**
 * Mengisi timestamp inisialisasi sistem di halaman Dashboard.
 */
function updateInitTime() {
  const el = document.getElementById('init-time');
  if (el) el.textContent = new Date().toLocaleTimeString('id-ID');
}

/* ─── LAND CARD HTML BUILDER ─────────────────────────── */

/**
 * Membuat HTML untuk kartu informasi bidang tanah.
 * @param {Array} land - Array hasil getLandInfo() dari kontrak
 * @returns {string} HTML string
 */
function buildLandCardHTML(land) {
  const [lid, loc, area, owner, docHash, isActive, regAt] = land;

  return `
    <div class="land-card">
      <div class="lc-header">
        <span class="land-id">LAND ID #${lid}</span>
        <span class="status-badge ${isActive ? 'status-active' : 'status-inactive'}">
          ${isActive ? '✅ Aktif' : '🚫 Freeze / Sengketa'}
        </span>
      </div>
      <div class="land-grid">
        <div class="land-field full">
          <div class="lf-label">📍 Lokasi / Alamat</div>
          <div class="lf-value">${loc}</div>
        </div>
        <div class="land-field">
          <div class="lf-label">📐 Luas Tanah</div>
          <div class="lf-value">${area.toString()} m²</div>
        </div>
        <div class="land-field">
          <div class="lf-label">📅 Tanggal Pendaftaran</div>
          <div class="lf-value">${formatTimestamp(regAt)}</div>
        </div>
        <div class="land-field full">
          <div class="lf-label">👤 Alamat Pemilik Sah</div>
          <div class="lf-value" style="color:var(--gold)">${owner}</div>
        </div>
        ${docHash ? `
        <div class="land-field full">
          <div class="lf-label">📄 Hash Dokumen (IPFS/SHA-256)</div>
          <div class="lf-value" style="color:var(--blue2)">${docHash}</div>
        </div>` : ''}
      </div>
    </div>
  `;
}

/**
 * Membuat HTML ringkas untuk preview kartu tanah (digunakan di transfer preview).
 * @param {Array} land - Array hasil getLandInfo()
 * @returns {string} HTML string
 */
function buildLandPreviewHTML(land) {
  const [lid, loc, area, owner, , isActive] = land;

  return `
    <div class="lc-header">
      <span class="land-id">LAND ID #${lid}</span>
      <span class="status-badge ${isActive ? 'status-active' : 'status-inactive'}">
        ${isActive ? '✅ Aktif' : '🚫 Freeze'}
      </span>
    </div>
    <div class="land-grid">
      <div class="land-field full">
        <div class="lf-label">📍 Lokasi</div>
        <div class="lf-value">${loc}</div>
      </div>
      <div class="land-field">
        <div class="lf-label">📐 Luas</div>
        <div class="lf-value">${area.toString()} m²</div>
      </div>
      <div class="land-field">
        <div class="lf-label">👤 Pemilik Sekarang</div>
        <div class="lf-value" style="color:var(--gold)">${shortAddr(owner)}</div>
      </div>
    </div>
  `;
}

/* ─── FORM HELPERS ───────────────────────────────────── */

/**
 * Mengosongkan semua field di form registrasi dan menyembunyikan hasil transaksi.
 */
function clearRegisterForm() {
  const fields = ['reg-location', 'reg-area', 'reg-owner', 'reg-hash', 'reg-notes'];
  fields.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  const txResult = document.getElementById('reg-tx-result');
  if (txResult) txResult.classList.remove('visible');
}

/**
 * Membatalkan proses transfer dan mereset form.
 */
function cancelTransfer() {
  const preview = document.getElementById('tr-preview');
  if (preview) preview.style.display = 'none';

  const landId  = document.getElementById('tr-land-id');
  const newOwner = document.getElementById('tr-new-owner');
  if (landId)   landId.value   = '';
  if (newOwner) newOwner.value = '';
}

/* ─── INITIALIZATION ─────────────────────────────────── */
// Jalankan saat DOM siap
document.addEventListener('DOMContentLoaded', () => {
  updateInitTime();
});
