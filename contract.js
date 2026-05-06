/* ═══════════════════════════════════════════════════════
   contract.js — Smart Contract ABI & Wallet/Provider Management
   SertifikatChain Land Registry dApp
   Kelompok 9 — Teknologi Blockchain Kelas C
   Institut Teknologi PLN — 2025
═══════════════════════════════════════════════════════ */

'use strict';

/* ─── ABI SMART CONTRACT LandRegistry.sol ────────────── */

/**
 * ABI (Application Binary Interface) mendefinisikan cara
 * front-end berinteraksi dengan smart contract di blockchain.
 *
 * Sesuai dengan smart contract LandRegistry.sol:
 *   - Events: LandRegistered, OwnershipTransferred, StatusUpdated
 *   - View functions (read-only, tanpa gas): landCount, admin, authorized, getLandInfo, verifyOwnership
 *   - Write functions (butuh gas + wallet): registerLand, transferOwnership, updateStatus
 */
const CONTRACT_ABI = [
  // ── Events ──────────────────────────────────────────
  "event LandRegistered(uint256 indexed landId, address indexed owner)",
  "event OwnershipTransferred(uint256 indexed landId, address indexed from, address indexed to)",
  "event StatusUpdated(uint256 indexed landId, bool isActive)",

  // ── State Variables (public getter otomatis) ─────────
  "function landCount() view returns (uint256)",
  "function admin() view returns (address)",
  "function authorized(address) view returns (bool)",

  // ── Read Functions (view / pure) ─────────────────────
  /**
   * getLandInfo: Mengambil data lengkap suatu bidang tanah.
   * @param _landId - ID bidang tanah (uint256)
   * @returns tuple: (landId, location, area, owner, documentHash, isActive, registeredAt)
   */
  "function getLandInfo(uint256 _landId) external view returns (uint256, string memory, uint256, address, string memory, bool, uint256)",

  /**
   * verifyOwnership: Memeriksa apakah suatu alamat adalah pemilik sah.
   * @param _landId - ID bidang tanah
   * @param _addr   - Alamat Ethereum yang dicek
   * @returns bool - true jika _addr adalah pemilik dan tanah berstatus aktif
   */
  "function verifyOwnership(uint256 _landId, address _addr) external view returns (bool)",

  // ── Write Functions (mengubah state blockchain) ───────
  /**
   * registerLand: Mendaftarkan bidang tanah baru.
   * Hanya bisa dipanggil oleh authorized address.
   * @param _location  - Lokasi / alamat tanah (string)
   * @param _area      - Luas tanah dalam m² (uint256)
   * @param _owner     - Alamat Ethereum pemilik (address)
   * @param _docHash   - Hash dokumen IPFS/SHA-256 (string)
   */
  "function registerLand(string memory _location, uint256 _area, address _owner, string memory _docHash) external",

  /**
   * transferOwnership: Memindahkan kepemilikan ke alamat baru.
   * Hanya bisa dipanggil oleh pemilik tanah saat ini.
   * @param _landId    - ID bidang tanah
   * @param _newOwner  - Alamat Ethereum pemilik baru
   */
  "function transferOwnership(uint256 _landId, address _newOwner) external",

  /**
   * updateStatus: Memperbarui status tanah (aktif / freeze / sengketa).
   * Hanya bisa dipanggil oleh authorized address.
   * @param _landId    - ID bidang tanah
   * @param _isActive  - Status baru (true = aktif, false = freeze)
   */
  "function updateStatus(uint256 _landId, bool _isActive) external",
];

/* ─── GLOBAL STATE ───────────────────────────────────── */

/** Ethers.js BrowserProvider (terhubung ke MetaMask) */
let provider = null;

/** Signer = akun yang sedang aktif di MetaMask */
let signer = null;

/** Instance smart contract dengan signer (untuk write) */
let contract = null;

/** Alamat wallet pengguna yang sedang terhubung */
let userAddress = null;

/** Alamat smart contract yang sudah di-deploy di Sepolia */
let contractAddress = localStorage.getItem('contractAddr') || '';

/* ─── SEPOLIA TESTNET CONFIG ─────────────────────────── */
const SEPOLIA_CHAIN_ID     = 11155111n;   // chainId desimal
const SEPOLIA_CHAIN_ID_HEX = '0xaa36a7'; // chainId hex untuk MetaMask

/* ─── WALLET CONNECTION ──────────────────────────────── */

/**
 * Menghubungkan MetaMask ke aplikasi.
 * Memvalidasi bahwa jaringan yang dipilih adalah Sepolia Testnet.
 * Menyimpan provider, signer, dan userAddress ke state global.
 */
async function connectWallet() {
  // Cek apakah MetaMask terinstal
  if (!window.ethereum) {
    toast('MetaMask tidak terdeteksi! Silakan instal MetaMask terlebih dahulu.', 'error');
    return;
  }

  try {
    // Minta akses ke akun MetaMask
    const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
    userAddress = accounts[0];

    // Inisialisasi provider dari MetaMask
    provider = new ethers.BrowserProvider(window.ethereum);
    signer   = await provider.getSigner();

    // Validasi jaringan: harus Sepolia
    const network = await provider.getNetwork();
    if (network.chainId !== SEPOLIA_CHAIN_ID) {
      toast('⚠️ Jaringan salah! Mengarahkan ke Sepolia Testnet...', 'error');
      await switchToSepolia();
      return;
    }

    // Update UI
    updateWalletUI();

    // Inisialisasi kontrak jika alamat sudah tersimpan
    if (contractAddress) {
      initContract();
    }

    toast(`✅ Wallet terhubung: ${shortAddr(userAddress)}`, 'success');
    refreshStats();

  } catch (err) {
    if (err.code === 4001) {
      // Pengguna menolak permintaan
      toast('❌ Koneksi ditolak oleh pengguna.', 'error');
    } else {
      toast('❌ Koneksi wallet gagal: ' + (err.message || err), 'error');
    }
  }
}

/**
 * Meminta MetaMask untuk berpindah ke jaringan Sepolia Testnet.
 */
async function switchToSepolia() {
  try {
    await window.ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: SEPOLIA_CHAIN_ID_HEX }],
    });
    // Setelah pindah jaringan, muat ulang halaman
    window.location.reload();
  } catch (err) {
    toast('Gagal berpindah jaringan. Silakan pindah ke Sepolia secara manual di MetaMask.', 'error');
  }
}

/**
 * Memutus koneksi wallet dari sisi aplikasi (bukan dari MetaMask).
 * MetaMask tidak memiliki API untuk disconnect, jadi kita hanya reset state lokal.
 */
function disconnectWallet() {
  provider    = null;
  signer      = null;
  contract    = null;
  userAddress = null;

  const btn = document.getElementById('btn-wallet');
  if (btn) {
    btn.textContent = '🦊 Connect Wallet';
    btn.classList.remove('connected');
  }

  const bar = document.getElementById('wallet-bar-dash');
  if (bar) bar.style.display = 'none';
}

/**
 * Memperbarui tampilan UI setelah wallet terhubung.
 */
function updateWalletUI() {
  // Update tombol navbar
  const btn = document.getElementById('btn-wallet');
  if (btn) {
    btn.textContent = `✅ ${shortAddr(userAddress)}`;
    btn.classList.add('connected');
  }

  // Tampilkan wallet info bar di dashboard
  const bar  = document.getElementById('wallet-bar-dash');
  const addr = document.getElementById('dash-addr');
  if (bar)  bar.style.display = 'flex';
  if (addr) addr.textContent  = userAddress;
}

/* ─── CONTRACT INITIALIZATION ────────────────────────── */

/**
 * Menginisialisasi instance smart contract dengan signer aktif.
 * Dipanggil setelah wallet terhubung dan alamat kontrak tersedia.
 */
function initContract() {
  if (!contractAddress || !signer) return;

  try {
    contract = new ethers.Contract(contractAddress, CONTRACT_ABI, signer);

    // Tampilkan tabel di dashboard setelah kontrak berhasil dimuat
    const noContractAlert = document.getElementById('dash-no-contract');
    const tableWrap       = document.getElementById('dash-table-wrap');
    if (noContractAlert) noContractAlert.style.display = 'none';
    if (tableWrap)       tableWrap.style.display       = 'block';

    toast('📄 Smart contract berhasil dimuat!', 'success');
  } catch (err) {
    toast('❌ Gagal inisialisasi kontrak: ' + err.message, 'error');
  }
}

/**
 * Mengembalikan instance kontrak read-only menggunakan provider saja.
 * Digunakan untuk fungsi view/verifikasi tanpa perlu wallet terhubung.
 * @returns {ethers.Contract|null}
 */
function getReadOnlyContract() {
  if (contract) return contract; // Prioritaskan yang sudah ada (dengan signer)

  if (!contractAddress) return null;

  // Buat provider read-only dari window.ethereum jika tersedia
  if (window.ethereum && !provider) {
    provider = new ethers.BrowserProvider(window.ethereum);
  }

  if (!provider) return null;

  return new ethers.Contract(contractAddress, CONTRACT_ABI, provider);
}

/**
 * Menyimpan alamat kontrak ke localStorage dan menginisialisasi ulang.
 * Dipanggil dari tombol "Simpan Alamat Kontrak" di halaman Transfer.
 */
function setContractAddress() {
  const input = document.getElementById('contract-addr');
  const addr  = input ? input.value.trim() : '';

  // Validasi format alamat Ethereum
  if (!ethers.isAddress(addr)) {
    toast('❌ Format alamat kontrak tidak valid! Pastikan diawali 0x.', 'error');
    return;
  }

  contractAddress = addr;
  localStorage.setItem('contractAddr', addr);

  // Inisialisasi kontrak jika wallet sudah terhubung
  if (signer) {
    initContract();
  } else {
    toast('✅ Alamat kontrak tersimpan! Hubungkan wallet untuk mulai berinteraksi.', 'success');
  }
}

/* ─── STATS REFRESH ──────────────────────────────────── */

/**
 * Memperbarui statistik real-time: block number dan jumlah tanah terdaftar.
 * Dipanggil setelah koneksi wallet atau perubahan data.
 */
async function refreshStats() {
  try {
    // Ambil block number terkini
    if (provider) {
      const blockNum = await provider.getBlockNumber();
      const blockStr = blockNum.toLocaleString('id-ID');

      const statBlock = document.getElementById('stat-block');
      const dsBlock   = document.getElementById('ds-block');
      if (statBlock) statBlock.textContent = blockStr;
      if (dsBlock)   dsBlock.textContent   = blockStr;
    }

    // Ambil jumlah tanah terdaftar dari kontrak
    const readContract = getReadOnlyContract();
    if (readContract) {
      const count = await readContract.landCount();
      const countStr = count.toString();

      const statTotal = document.getElementById('stat-total');
      const dsTotal   = document.getElementById('ds-total');
      if (statTotal) statTotal.textContent = countStr;
      if (dsTotal)   dsTotal.textContent   = countStr;
    }
  } catch {
    /* Silent — stats tidak kritis, gagal tidak apa-apa */
  }
}

/* ─── METAMASK EVENT LISTENERS ───────────────────────── */

// Pasang event listener saat window sudah load
window.addEventListener('load', () => {
  // Isi input kontrak dari localStorage jika ada
  const input = document.getElementById('contract-addr');
  if (input && contractAddress) input.value = contractAddress;

  if (window.ethereum) {
    // Handle perubahan akun MetaMask
    window.ethereum.on('accountsChanged', accounts => {
      if (accounts.length === 0) {
        disconnectWallet();
        toast('Wallet terputus.', 'info');
      } else {
        userAddress = accounts[0];
        updateWalletUI();
        toast(`🔄 Akun berganti ke ${shortAddr(userAddress)}`, 'info');
      }
    });

    // Handle perubahan jaringan — reload halaman
    window.ethereum.on('chainChanged', () => {
      window.location.reload();
    });

    // Auto-connect jika pengguna sudah pernah connect sebelumnya
    autoConnect();
  }
});

/**
 * Mencoba auto-connect ke MetaMask jika pengguna sudah pernah memberikan izin.
 * Tidak akan memunculkan popup permintaan baru.
 */
async function autoConnect() {
  try {
    const accounts = await window.ethereum.request({ method: 'eth_accounts' });

    if (accounts.length > 0) {
      userAddress = accounts[0];
      provider    = new ethers.BrowserProvider(window.ethereum);
      signer      = await provider.getSigner();

      updateWalletUI();

      if (contractAddress) initContract();

      refreshStats();
    }
  } catch {
    /* Silent — auto-connect gagal tidak masalah */
  }
}
