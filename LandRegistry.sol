// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

/**
 * @title  LandRegistry
 * @notice Sistem Pencatatan Sertifikat Tanah Berbasis Blockchain
 * @dev    Proyek UTS Teknologi Blockchain — Kelompok 9 Kelas C
 *         Institut Teknologi PLN — 2025
 *
 *         Deploy ke: Ethereum Sepolia Testnet
 *         Tool:      Remix IDE / Hardhat
 */
contract LandRegistry {

    // ─── STATE VARIABLES ──────────────────────────────────────

    /// @notice Alamat admin utama (deployer kontrak)
    address public admin;

    /// @notice Counter auto-increment untuk Land ID
    uint256 public landCount;

    /// @notice Mapping dari Land ID ke data bidang tanah
    mapping(uint256 => Land) public lands;

    /// @notice Mapping alamat yang berhak mendaftarkan/update tanah
    mapping(address => bool) public authorized;

    // ─── STRUCT ────────────────────────────────────────────────

    /**
     * @dev Struktur data untuk setiap bidang tanah
     */
    struct Land {
        uint256 landId;         // ID unik bidang tanah (auto-increment)
        string  location;       // Alamat atau koordinat tanah
        uint256 area;           // Luas tanah dalam meter persegi
        address owner;          // Alamat Ethereum pemilik sah
        string  documentHash;   // Hash SHA-256 / IPFS CID dokumen sertifikat
        bool    isActive;       // Status: true = aktif, false = freeze/sengketa
        uint256 registeredAt;   // Unix timestamp saat pendaftaran
    }

    // ─── EVENTS ────────────────────────────────────────────────

    /**
     * @dev Dipancarkan ketika bidang tanah baru berhasil didaftarkan
     */
    event LandRegistered(
        uint256 indexed landId,
        address indexed owner,
        string  location,
        uint256 area,
        uint256 timestamp
    );

    /**
     * @dev Dipancarkan ketika kepemilikan tanah berpindah
     */
    event OwnershipTransferred(
        uint256 indexed landId,
        address indexed from,
        address indexed to,
        uint256 timestamp
    );

    /**
     * @dev Dipancarkan ketika status tanah diperbarui
     */
    event StatusUpdated(
        uint256 indexed landId,
        bool    isActive,
        uint256 timestamp
    );

    /**
     * @dev Dipancarkan ketika authorized operator ditambahkan/dihapus
     */
    event AuthorizationChanged(address indexed operator, bool status);

    // ─── MODIFIERS ─────────────────────────────────────────────

    /**
     * @dev Hanya admin yang dapat memanggil fungsi ini
     */
    modifier onlyAdmin() {
        require(msg.sender == admin, "LandRegistry: Hanya admin yang diizinkan");
        _;
    }

    /**
     * @dev Hanya authorized operator yang dapat memanggil fungsi ini
     */
    modifier onlyAuthorized() {
        require(authorized[msg.sender], "LandRegistry: Tidak memiliki otorisasi");
        _;
    }

    /**
     * @dev Hanya pemilik sah tanah yang dapat memanggil fungsi ini
     * @param _landId ID bidang tanah
     */
    modifier onlyLandOwner(uint256 _landId) {
        require(
            lands[_landId].owner == msg.sender,
            "LandRegistry: Bukan pemilik tanah ini"
        );
        _;
    }

    /**
     * @dev Memastikan Land ID valid (sudah terdaftar)
     * @param _landId ID bidang tanah
     */
    modifier validLandId(uint256 _landId) {
        require(_landId > 0 && _landId <= landCount, "LandRegistry: Land ID tidak valid");
        _;
    }

    // ─── CONSTRUCTOR ───────────────────────────────────────────

    /**
     * @dev Inisialisasi kontrak: set admin = deployer, admin otomatis authorized
     */
    constructor() {
        admin                 = msg.sender;
        authorized[msg.sender] = true;
        emit AuthorizationChanged(msg.sender, true);
    }

    // ─── WRITE FUNCTIONS ───────────────────────────────────────

    /**
     * @notice Mendaftarkan bidang tanah baru ke blockchain
     * @dev    Hanya authorized address yang bisa memanggil fungsi ini
     *
     * @param _location   Alamat atau koordinat GPS bidang tanah
     * @param _area       Luas tanah dalam meter persegi (m²)
     * @param _owner      Alamat Ethereum pemilik sah
     * @param _docHash    Hash SHA-256 atau IPFS CID dokumen sertifikat
     *
     * @return landId     ID bidang tanah yang baru terdaftar
     */
    function registerLand(
        string  memory _location,
        uint256        _area,
        address        _owner,
        string  memory _docHash
    )
        external
        onlyAuthorized
        returns (uint256 landId)
    {
        // Validasi input
        require(bytes(_location).length > 0, "Lokasi tidak boleh kosong");
        require(_area > 0,                   "Luas tanah harus lebih dari 0");
        require(_owner != address(0),        "Alamat pemilik tidak valid");

        // Auto-increment Land ID
        landCount++;
        landId = landCount;

        // Simpan data ke mapping
        lands[landId] = Land({
            landId:       landId,
            location:     _location,
            area:         _area,
            owner:        _owner,
            documentHash: _docHash,
            isActive:     true,
            registeredAt: block.timestamp
        });

        emit LandRegistered(landId, _owner, _location, _area, block.timestamp);
    }

    /**
     * @notice Memindahkan kepemilikan bidang tanah ke alamat baru
     * @dev    Hanya pemilik tanah saat ini yang dapat memindahkan
     *
     * @param _landId    ID bidang tanah yang akan dipindahkan
     * @param _newOwner  Alamat Ethereum pemilik baru
     */
    function transferOwnership(uint256 _landId, address _newOwner)
        external
        validLandId(_landId)
        onlyLandOwner(_landId)
    {
        require(_newOwner != address(0),            "Alamat pemilik baru tidak valid");
        require(_newOwner != msg.sender,            "Pemilik baru tidak boleh sama");
        require(lands[_landId].isActive,            "Tanah dalam status freeze/sengketa");

        address previousOwner = lands[_landId].owner;
        lands[_landId].owner  = _newOwner;

        emit OwnershipTransferred(_landId, previousOwner, _newOwner, block.timestamp);
    }

    /**
     * @notice Memperbarui status aktif / freeze suatu bidang tanah
     * @dev    Hanya authorized operator yang dapat mengubah status
     *
     * @param _landId    ID bidang tanah
     * @param _isActive  true = aktif, false = freeze/sengketa
     */
    function updateStatus(uint256 _landId, bool _isActive)
        external
        validLandId(_landId)
        onlyAuthorized
    {
        require(lands[_landId].isActive != _isActive, "Status sudah sama");

        lands[_landId].isActive = _isActive;

        emit StatusUpdated(_landId, _isActive, block.timestamp);
    }

    /**
     * @notice Menambahkan atau menghapus authorized operator
     * @dev    Hanya admin yang dapat mengubah otorisasi
     *
     * @param _operator  Alamat Ethereum operator
     * @param _status    true = tambah otorisasi, false = cabut otorisasi
     */
    function setAuthorized(address _operator, bool _status)
        external
        onlyAdmin
    {
        require(_operator != address(0), "Alamat operator tidak valid");
        authorized[_operator] = _status;
        emit AuthorizationChanged(_operator, _status);
    }

    // ─── READ FUNCTIONS (view) ─────────────────────────────────

    /**
     * @notice Mengambil seluruh data suatu bidang tanah
     * @dev    Bisa dipanggil siapa pun tanpa gas (view function)
     *
     * @param _landId  ID bidang tanah yang dicari
     * @return         Tuple berisi semua field struct Land
     */
    function getLandInfo(uint256 _landId)
        external
        view
        validLandId(_landId)
        returns (
            uint256 landId,
            string  memory location,
            uint256 area,
            address owner,
            string  memory documentHash,
            bool    isActive,
            uint256 registeredAt
        )
    {
        Land memory land = lands[_landId];
        return (
            land.landId,
            land.location,
            land.area,
            land.owner,
            land.documentHash,
            land.isActive,
            land.registeredAt
        );
    }

    /**
     * @notice Memverifikasi apakah alamat tertentu adalah pemilik sah suatu tanah
     * @dev    Bisa dipanggil siapa pun tanpa gas. Mengembalikan false jika tanah freeze.
     *
     * @param _landId  ID bidang tanah
     * @param _addr    Alamat Ethereum yang ingin diverifikasi
     * @return         true jika _addr adalah pemilik sah dan tanah berstatus aktif
     */
    function verifyOwnership(uint256 _landId, address _addr)
        external
        view
        validLandId(_landId)
        returns (bool)
    {
        Land memory land = lands[_landId];
        return (land.owner == _addr && land.isActive);
    }
}
