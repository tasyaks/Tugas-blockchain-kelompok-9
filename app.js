

'use strict';

/* ════════════════════════════════════════════════════════
   BAGIAN 1 — PENDAFTARAN TANAH (registerLand)
════════════════════════════════════════════════════════ */

/**
 * Mendaftarkan bidang tanah baru ke blockchain.
 * Hanya bisa dipanggil oleh authorized address (admin kelurahan).
 *
 * Alur:
 *   1. Validasi input form
 *   2. Panggil contract.registerLand(...)
 *   3. Tunggu konfirmasi transaksi (receipt)
 *   4. Ambil Land ID baru dari event LandRegistered
 *   5. Tampilkan hasil & hash transaksi
 */
async function registerLand() {
  // Pastikan kontrak sudah siap
  if (!contract) {
    toast('❌ Kontrak belum dimuat! Hubungkan wallet dan simpan alamat kontrak terlebih dahulu.', 'error');
    return;
  }

  // Ambil nilai dari form
  const location = document.getElementById('reg-location').value.trim();
  const area     = document.getElementById('reg-area').value.trim();
  const owner    = document.getElementById('reg-owner').value.trim();
  const docHash  = document.getElementById('reg-hash').value.trim() || '';

  // ─ Validasi Input ─
  if (!location) {
    toast('❌ Lokasi tanah harus diisi!', 'error');
    return;
  }
  if (!area || Number(area) <= 0) {
    toast('❌ Luas tanah harus lebih dari 0 m²!', 'error');
    return;
  }
  if (!ethers.isAddress(owner)) {
    toast('❌ Alamat Ethereum pemilik tidak valid! Pastikan diawali 0x.', 'error');
    return;
  }

  // Mulai proses — tampilkan loading
  setLoading('btn-register', true);

  try {
    // ─ Kirim Transaksi ke Blockchain ─
    const tx = await contract.registerLand(
      location,
      BigInt(area), // Konversi ke BigInt untuk uint256 Solidity
      owner,
      docHash
    );

    toast('⏳ Transaksi dikirim, menunggu konfirmasi jaringan...', 'info');

    // Tunggu hingga transaksi dikonfirmasi (minimal 1 block)
    const receipt = await tx.wait();

    // ─ Ambil Land ID Baru dari Event ─
    let newId = '?';
    if (receipt && receipt.logs) {
      receipt.logs.forEach(log => {
        try {
          const parsed = contract.interface.parseLog(log);
          if (parsed && parsed.name === 'LandRegistered') {
            newId = parsed.args[0].toString(); // Argumen pertama = landId
          }
        } catch {
          /* Skip log yang tidak bisa diparse */
        }
      });
    }

    // ─ Tampilkan Hasil Transaksi ─
    const txResultEl = document.getElementById('reg-tx-result');
    const newIdEl    = document.getElementById('reg-new-id');
    const txHashEl   = document.getElementById('reg-tx-hash');
    const scanLinkEl = document.getElementById('reg-etherscan');

    if (newIdEl)    newIdEl.textContent = `#${newId}`;
    if (txHashEl)   txHashEl.textContent = tx.hash;
    if (scanLinkEl) scanLinkEl.href = etherscanLink(tx.hash);
    if (txResultEl) txResultEl.classList.add('visible');

    // Tambahkan ke log aktivitas
    addActivity(
      '📝',
      `Tanah #${newId} Berhasil Didaftarkan`,
      `Pemilik: ${shortAddr(owner)} | Lokasi: ${location.slice(0, 40)}${location.length > 40 ? '...' : ''}`
    );

    toast(`✅ Tanah berhasil didaftarkan dengan ID #${newId}!`, 'success');

    // Perbarui statistik
    await refreshStats();

  } catch (err) {
    // Tangani berbagai jenis error
    const errMsg = err.reason || err.data?.message || err.message || 'Error tidak diketahui';
    toast(`❌ Gagal mendaftarkan: ${errMsg}`, 'error');
  } finally {
    // Selalu kembalikan tombol ke kondisi normal
    setLoading('btn-register', false);
  }
}

/* ════════════════════════════════════════════════════════
   BAGIAN 2 — VERIFIKASI & PENCARIAN TANAH (getLandInfo)
════════════════════════════════════════════════════════ */

/**
 * Mengambil dan menampilkan informasi lengkap suatu bidang tanah
 * berdasarkan Land ID. Bisa digunakan tanpa wallet terhubung (read-only).
 *
 * Alur:
 *   1. Validasi input Land ID
 *   2. Gunakan read-only contract (tidak butuh signer)
 *   3. Panggil getLandInfo(landId)
 *   4. Render hasil ke halaman
 */
async function getLandInfo() {
  const landId = document.getElementById('ver-land-id').value.trim();

  if (!landId || Number(landId) < 1) {
    toast('❌ Land ID tidak valid! Masukkan angka positif.', 'error');
    return;
  }

  // Gunakan kontrak read-only (tidak wajib wallet connect)
  const readContract = getReadOnlyContract();
  if (!readContract) {
    toast('❌ Set alamat kontrak terlebih dahulu di halaman Transfer → Konfigurasi Kontrak.', 'error');
    return;
  }

  // Tampilkan loading state
  const resultDiv = document.getElementById('ver-result');
  resultDiv.style.display = 'block';
  resultDiv.innerHTML = `
    <div style="font-family:var(--mono); font-size:0.8rem; color:var(--text2); padding:1rem 0; display:flex; align-items:center; gap:8px;">
      <span class="spinner"></span> Mengambil data dari blockchain...
    </div>
  `;

  try {
    // Panggil smart contract
    const land = await readContract.getLandInfo(landId);

    // Render kartu hasil menggunakan buildLandCardHTML dari utils.js
    resultDiv.innerHTML = buildLandCardHTML(land);

  } catch (err) {
    // Land ID tidak ditemukan atau kontrak error
    resultDiv.innerHTML = `
      <div class="alert alert-warn">
        ❌ Data tidak ditemukan untuk Land ID <strong>#${landId}</strong>.
        Pastikan ID benar, kontrak sudah di-deploy, dan jaringan sesuai (Sepolia).
      </div>
    `;
  }
}

/* ════════════════════════════════════════════════════════
   BAGIAN 3 — VERIFIKASI KEPEMILIKAN SPESIFIK
════════════════════════════════════════════════════════ */

/**
 * Memverifikasi apakah alamat Ethereum tertentu adalah pemilik sah
 * dari suatu bidang tanah. Bisa digunakan tanpa wallet (read-only).
 *
 * Alur:
 *   1. Validasi Land ID dan alamat Ethereum
 *   2. Panggil verifyOwnership(landId, addr)
 *   3. Tampilkan hasil verifikasi (ya / bukan pemilik)
 */
async function verifyOwnership() {
  const landId = document.getElementById('chk-land-id').value.trim();
  const addr   = document.getElementById('chk-addr').value.trim();

  // Validasi input
  if (!landId) {
    toast('❌ Land ID harus diisi!', 'error');
    return;
  }
  if (!addr) {
    toast('❌ Alamat yang ingin dicek harus diisi!', 'error');
    return;
  }
  if (!ethers.isAddress(addr)) {
    toast('❌ Format alamat Ethereum tidak valid!', 'error');
    return;
  }

  const readContract = getReadOnlyContract();
  if (!readContract) {
    toast('❌ Set alamat kontrak terlebih dahulu!', 'error');
    return;
  }

  // Tampilkan loading
  const resultDiv = document.getElementById('chk-result');
  resultDiv.style.display = 'block';
  resultDiv.innerHTML = '<span class="spinner"></span>';

  try {
    // Panggil fungsi verifyOwnership di smart contract
    const isOwner = await readContract.verifyOwnership(landId, addr);

    if (isOwner) {
      resultDiv.innerHTML = `
        <div class="alert alert-success">
          ✅ <strong>TERVERIFIKASI</strong> — Alamat
          <strong style="color:var(--gold)">${shortAddr(addr)}</strong>
          adalah pemilik sah bidang tanah <strong>#${landId}</strong>.
        </div>
      `;
    } else {
      resultDiv.innerHTML = `
        <div class="alert alert-warn">
          ❌ <strong>BUKAN PEMILIK</strong> — Alamat
          <strong>${shortAddr(addr)}</strong>
          bukan pemilik sah bidang tanah <strong>#${landId}</strong>,
          atau status tanah sedang freeze/sengketa.
        </div>
      `;
    }
  } catch (err) {
    resultDiv.innerHTML = `
      <div class="alert alert-warn">
        ❌ Verifikasi gagal: ${err.message}
      </div>
    `;
  }
}

/* ════════════════════════════════════════════════════════
   BAGIAN 4 — TRANSFER KEPEMILIKAN (transferOwnership)
════════════════════════════════════════════════════════ */

/**
 * Menampilkan preview sebelum melakukan transfer kepemilikan.
 * Mengambil info tanah saat ini dan menampilkannya beserta tujuan transfer.
 *
 * Alur:
 *   1. Validasi input Land ID & alamat penerima
 *   2. Ambil info tanah menggunakan getLandInfo
 *   3. Render preview card + info penerima
 *   4. Tampilkan tombol Konfirmasi dan Batal
 */
async function previewTransfer() {
  const landId   = document.getElementById('tr-land-id').value.trim();
  const newOwner = document.getElementById('tr-new-owner').value.trim();

  // Validasi
  if (!landId) {
    toast('❌ Land ID harus diisi!', 'error');
    return;
  }
  if (!ethers.isAddress(newOwner)) {
    toast('❌ Alamat penerima tidak valid! Pastikan diawali 0x.', 'error');
    return;
  }

  const readContract = getReadOnlyContract();
  if (!readContract) {
    toast('❌ Set alamat kontrak terlebih dahulu!', 'error');
    return;
  }

  try {
    // Ambil data tanah saat ini
    const land = await readContract.getLandInfo(landId);

    // Render preview card menggunakan buildLandPreviewHTML dari utils.js
    const previewCard = document.getElementById('tr-preview-card');
    if (previewCard) previewCard.innerHTML = buildLandPreviewHTML(land);

    // Tampilkan alamat tujuan
    const destAddr = document.getElementById('tr-dest-addr');
    if (destAddr) destAddr.textContent = newOwner;

    // Tampilkan section preview
    const preview = document.getElementById('tr-preview');
    if (preview) preview.style.display = 'block';

  } catch (err) {
    toast(`❌ Tidak dapat memuat info tanah #${landId}: ${err.message}`, 'error');
  }
}

/**
 * Mengeksekusi transfer kepemilikan tanah setelah konfirmasi preview.
 * Hanya bisa dipanggil oleh pemilik tanah saat ini.
 *
 * Alur:
 *   1. Pastikan wallet terhubung
 *   2. Panggil contract.transferOwnership(landId, newOwner)
 *   3. Tunggu konfirmasi transaksi
 *   4. Tampilkan hash transaksi & link Etherscan
 */
async function transferOwnership() {
  // Wajib wallet terhubung untuk write transaction
  if (!contract) {
    toast('❌ Hubungkan wallet MetaMask terlebih dahulu!', 'error');
    return;
  }

  const landId   = document.getElementById('tr-land-id').value.trim();
  const newOwner = document.getElementById('tr-new-owner').value.trim();

  if (!landId || !ethers.isAddress(newOwner)) {
    toast('❌ Data transfer tidak lengkap!', 'error');
    return;
  }

  // Tampilkan loading
  setLoading('btn-transfer', true);

  try {
    // ─ Kirim Transaksi Transfer ─
    const tx = await contract.transferOwnership(landId, newOwner);

    toast('⏳ Transfer dikirim ke blockchain, menunggu konfirmasi...', 'info');

    // Tunggu konfirmasi
    await tx.wait();

    // ─ Tampilkan Hasil ─
    const txResult  = document.getElementById('tr-tx-result');
    const txHashEl  = document.getElementById('tr-tx-hash');
    const scanLink  = document.getElementById('tr-etherscan');

    if (txHashEl)   txHashEl.textContent = tx.hash;
    if (scanLink)   scanLink.href = etherscanLink(tx.hash);
    if (txResult)   txResult.classList.add('visible');

    // Sembunyikan preview setelah berhasil
    const preview = document.getElementById('tr-preview');
    if (preview) preview.style.display = 'none';

    // Catat di log aktivitas
    addActivity(
      '🔄',
      `Kepemilikan Land #${landId} Dipindahkan`,
      `Penerima baru: ${shortAddr(newOwner)}`
    );

    toast(`✅ Transfer kepemilikan tanah #${landId} berhasil!`, 'success');
    await refreshStats();

  } catch (err) {
    const errMsg = err.reason || err.data?.message || err.message || 'Error tidak diketahui';
    toast(`❌ Transfer gagal: ${errMsg}`, 'error');
  } finally {
    setLoading('btn-transfer', false);
  }
}

/* ════════════════════════════════════════════════════════
   BAGIAN 5 — UPDATE STATUS TANAH (updateStatus)
════════════════════════════════════════════════════════ */

/**
 * Memperbarui status tanah menjadi aktif atau freeze/sengketa.
 * Hanya bisa dipanggil oleh authorized address.
 *
 * Alur:
 *   1. Validasi input
 *   2. Panggil contract.updateStatus(landId, isActive)
 *   3. Tampilkan hash transaksi
 */
async function updateStatus() {
  if (!contract) {
    toast('❌ Hubungkan wallet terlebih dahulu!', 'error');
    return;
  }

  const landId   = document.getElementById('upd-land-id').value.trim();
  const isActive = document.getElementById('upd-status').value === 'true';

  if (!landId) {
    toast('❌ Land ID harus diisi!', 'error');
    return;
  }

  try {
    // Kirim transaksi update status
    const tx = await contract.updateStatus(landId, isActive);

    toast('⏳ Memperbarui status, menunggu konfirmasi...', 'info');
    await tx.wait();

    // Tampilkan hash
    const txResult = document.getElementById('upd-tx-result');
    const txHashEl = document.getElementById('upd-tx-hash');
    if (txHashEl) txHashEl.textContent = tx.hash;
    if (txResult) txResult.classList.add('visible');

    // Catat aktivitas
    const statusLabel = isActive ? 'Aktif ✅' : 'Freeze / Sengketa 🚫';
    addActivity(
      '⚙️',
      `Status Land #${landId} Diperbarui`,
      `Status baru: ${statusLabel}`
    );

    toast(`✅ Status tanah #${landId} berhasil diperbarui menjadi: ${statusLabel}`, 'success');

  } catch (err) {
    const errMsg = err.reason || err.data?.message || err.message || 'Error tidak diketahui';
    toast(`❌ Gagal update status: ${errMsg}`, 'error');
  }
}

/* ════════════════════════════════════════════════════════
   BAGIAN 6 — DASHBOARD (refreshDashboard)
════════════════════════════════════════════════════════ */

/**
 * Memuat ulang seluruh data dashboard:
 *   - Statistik (total tanah, block, aktif)
 *   - Tabel daftar semua bidang tanah
 *
 * Dipanggil setiap kali pengguna masuk ke halaman Dashboard.
 */
async function refreshDashboard() {
  // Perbarui stats (block & count)
  await refreshStats();

  // Hentikan jika kontrak belum ada
  const readContract = getReadOnlyContract();
  if (!readContract) return;

  const tbody = document.getElementById('land-table-body');
  if (!tbody) return;

  // Tampilkan skeleton loading
  tbody.innerHTML = `
    <tr>
      <td colspan="6" style="text-align:center; color:var(--text3); padding:2rem;">
        <span class="spinner"></span> Memuat data dari blockchain...
      </td>
    </tr>
  `;

  try {
    const count = await readContract.landCount();

    // Jika belum ada tanah terdaftar
    if (count === 0n) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" style="text-align:center; color:var(--text3); padding:2rem;">
            Belum ada tanah yang terdaftar. Daftarkan tanah pertama!
          </td>
        </tr>
      `;
      const dsActive = document.getElementById('ds-active');
      if (dsActive) dsActive.textContent = '0';
      return;
    }

    // Kosongkan tabel dan isi dengan data
    tbody.innerHTML = '';
    let activeCount = 0;

    // Loop dari ID 1 hingga count
    for (let i = 1; i <= count; i++) {
      try {
        const land = await readContract.getLandInfo(i);
        const [lid, loc, area, owner, , isActive] = land;

        if (isActive) activeCount++;

        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td class="td-id">#${lid}</td>
          <td title="${loc}">${loc.length > 35 ? loc.slice(0, 35) + '...' : loc}</td>
          <td>${area.toString()} m²</td>
          <td class="td-addr" title="${owner}">${shortAddr(owner)}</td>
          <td>
            <span class="status-badge ${isActive ? 'status-active' : 'status-inactive'}">
              ${isActive ? '✅ Aktif' : '🚫 Freeze'}
            </span>
          </td>
          <td>
            <button class="action-btn" onclick="quickVerify(${lid})">🔍 Detail</button>
          </td>
        `;
        tbody.appendChild(tr);

      } catch {
        /* Skip jika satu ID gagal dimuat */
      }
    }

    // Perbarui jumlah tanah aktif
    const dsActive = document.getElementById('ds-active');
    if (dsActive) dsActive.textContent = activeCount.toString();

  } catch (err) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align:center; color:var(--red); padding:2rem;">
          ❌ Gagal memuat data: ${err.message}
        </td>
      </tr>
    `;
  }
}

/**
 * Shortcut: klik tombol Detail di tabel dashboard
 * → pindah ke halaman Verifikasi dan langsung cari Land ID tersebut.
 * @param {number} landId - ID bidang tanah
 */
function quickVerify(landId) {
  const input = document.getElementById('ver-land-id');
  if (input) input.value = landId;
  showPage('verify');
  getLandInfo();
}
