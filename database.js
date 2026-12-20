/* DATABASE FORM LANGSIR JAKK - edit data rute di file ini */
window.LANGSIR_DB = {
  jakkTracks: [
    ["jakk-i", "I"], ["jakk-ii", "II"], ["jakk-iii", "III"],
    ["jakk-iv", "IV"], ["jakk-v", "V"], ["jakk-vi", "VI"],
    ["jakk-vii", "VII"], ["jakk-viii", "VIII"], ["jakk-ix", "IX"],
    ["jakk-x", "X"], ["jakk-xi", "XI"]
  ],
  serviceTracks: ["jakk-vii", "jakk-viii", "jakk-ix"],
  daoTracks: Array.from({ length: 11 }, (_, i) => [`dao-${i + 1}`, String(i + 1)]),
  cabinSignals: ["L104", "L124", "L144", "L44A"],

  startSignals: {
    "jakk-i": "JL182", "jakk-ii": "JL182", "jakk-iii": "JL162",
    "jakk-iv": "JL142", "jakk-v": "JL122", "jakk-vi": "JL102",
    "jakk-vii": "JL82", "jakk-viii": "JL62", "jakk-ix": "JL42",
    "jakk-x": "J22", "jakk-xi": "J12"
  },

  jakkDaoSwitches: {
    "jakk-vii": ["W83A", "W83B1", "W63C1", "W63C2", "W43C", "W45"],
    "jakk-viii": ["W63A", "W63B1", "W63B2", "W63C1", "W63C2", "W43C", "W45"],
    "jakk-ix": ["W43A1", "W43A2", "W43A3", "W43B", "W43C", "W45"]
  },

  /* Susunan wesel JAKK–DAO dan arah baliknya telah diverifikasi pengguna. */
  verifiedJakkDao: true,

  /*
   * Tangga wesel sisi barat DAO, dibaca dari mulut masuk W2 menuju jalur.
   * Jalur 8 dan 9 sama-sama melewati W10 karena W10 adalah pemisah keduanya.
   */
  daoWestSwitches: {
    "dao-1": ["W2", "W4", "W6"],
    "dao-2": ["W2", "W4", "W6", "W9"],
    "dao-3": ["W2", "W4", "W6", "W9"],
    "dao-4": ["W2", "W4", "W7"],
    "dao-5": ["W2", "W4", "W7"],
    "dao-6": ["W2", "W3"],
    "dao-7": ["W2", "W3", "W5"],
    "dao-8": ["W2", "W3", "W5", "W8", "W10"],
    "dao-9": ["W2", "W3", "W5", "W8", "W10"],
    "dao-10": ["W2", "W3", "W5", "W8", "W11"],
    "dao-11": ["W2", "W3", "W5", "W8", "W11"]
  },

  /*
   * Topologi tangga wesel sisi timur DAO dari gambar emplasemen pengguna.
   * Setiap pasangan adalah sambungan fisik. script.js mencari lintasan unik
   * di jaringan ini sehingga wesel di antara jalur masuk dan jalur gandeng
   * tidak ada yang terlewat. Contoh 5 ke 8: W14, W15, W15B, W16.
   */
  daoEastEdges: [
    ["dao-4", "W14"], ["dao-5", "W14"], ["W14", "W15"],
    ["dao-6", "W13"], ["dao-7", "W13"], ["W13", "W15"],
    ["W15", "W15B"],
    ["dao-2", "W15A"], ["dao-3", "W15A"], ["W15A", "W15B"],
    ["W15B", "W16"], ["dao-8", "W16"],
    ["W16", "W17"], ["dao-9", "W17"],
    ["W17", "W18"], ["dao-10", "W18"],
    ["W18", "W20"], ["dao-1", "W20"],
    ["W20", "W19"], ["dao-11", "W19"]
  ],

  verifiedDaoTopology: true,

  level: {
    "jakk-xi": 0, "jakk-x": 1, "jakk-ix": 2, "jakk-viii": 3,
    "jakk-vii": 4, "jakk-vi": 5, "jakk-v": 6, "jakk-iv": 7,
    "jakk-iii": 8, "jakk-ii": 9, "jakk-i": 10
  },
  levelSwitches: {
    0: ["W13A", "W13B"], 1: ["W23A", "W23B"],
    2: ["W43A", "W43B", "W43C"], 3: ["W63A", "W63B", "W63C"],
    4: ["W83A", "W83B", "W83C"], 5: ["W103A", "W103B", "W103C"],
    6: ["W123A", "W123B", "W123C"], 7: ["W143A", "W143B", "W143C"],
    8: ["W163A", "W163B", "W163C"], 9: ["W181", "W163A"], 10: ["W181"]
  },
  cabinLevel: { L44A: 2, L104: 5, L124: 6, L144: 7 },

  verifiedRoutes: {
    "jakk-ix|dao-5": {
      signals: ["JL42", "L44B"],
      jakk: ["W43A1", "W43A2", "W43A3", "W43B", "W43C", "W45"],
      dao: ["W2", "W4", "W7"],
      verified: true
    }
  },

  /*
   * OPSI LANGSIR 1 KERETA BAGASI.
   * KA di "trains" mendapat pilihan tambahan di dialog Isi jalur. Pola 3 gerakan:
   *   1. R (mis. R41) dari JAKK IX ke jalur x DAO  -> sinyal & wesel otomatis.
   *   2. 1 BAGASI dari jalur x DAO ke jalur 11A DAO -> wesel DAO jalur x + sinyal toStorage.
   *   3. L (mis. L41) dari jalur 11A DAO ke JAKK VII/VIII/IX.
   * Sinyal dan wesel gerakan 3 belum ada datanya: isi fromStorage.signals dan
   * fromStorage.switches bila sudah diverifikasi. Selama kosong, kolom keterangan
   * gerakan 3 dicetak kosong untuk diisi tangan.
   */
  bagasi: {
    trains: ["R41"],
    origin: "jakk-ix",
    storageTrack: "11A",
    toStorage: { signals: ["L46A", "L44B"] },
    fromStorage: { signals: [], switches: [] }
  },

  /* JAM MULAI LANGSIR di form = jam KA + menit ini.
   * R: jam datang JAKK + 4 menit (00:19 -> 00:23). L: jam dinas lok + 4 menit.
   * KA tanpa jam memakai "Jam mulai" di Data petugas dan jam. */
  startOffsetMinutes: 4,

  /* GEOMETRI ARSIR - viewBox sama dengan gambar asli 2800 x 1155. */
  geometry: {
    jakkToDaoMouth: {
      "jakk-vii": "M145 608 H445 C482 608 480 548 525 548 H580 L682 608 H790 L895 675 H1610 L1640 619",
      "jakk-viii": "M145 675 H470 C510 675 505 608 545 608 H680 L790 675 H1610 L1640 619",
      "jakk-ix": "M145 744 H490 C530 744 525 675 565 675 H1610 L1640 619"
    },
    daoWestLeg: {
      "dao-1": " L1666 548 L1775 300 H1958",
      "dao-2": " L1666 548 L1710 471 L1890 394 H1958",
      "dao-3": " L1666 548 L1710 471 L1890 394 L1936 467 H1958",
      "dao-4": " L1666 548 H1958",
      "dao-5": " L1666 548 H1724 L1795 615 H1958",
      "dao-6": " L1708 675 H1958",
      "dao-7": " L1708 675 L1750 744 L1890 772 H1958",
      "dao-8": " L1708 675 L1835 866 H1958",
      "dao-9": " L1708 675 L1835 866 H1890 L1950 944 H1958",
      "dao-10": " L1708 675 L1850 1018 H1958",
      "dao-11": " L1708 675 L1870 1087 H1958"
    },
    daoEastLeg: {
      "dao-1": { y: 300, joinX: 2650, bendX: 2353, d: "M2085 300 H2353 L2650 548" },
      "dao-2": { y: 394, joinX: 2410, bendX: 2267, d: "M2085 394 H2267 L2410 548" },
      "dao-3": { y: 467, joinX: 2368, bendX: 2297, d: "M2085 467 H2297 L2368 548" },
      "dao-4": { y: 548, joinX: 2335, d: "M2085 548 H2335" },
      "dao-5": { y: 615, joinX: 2204, bendX: 2133, d: "M2085 615 H2133 L2204 548" },
      "dao-6": { y: 675, joinX: 2308, bendX: 2200, d: "M2085 675 H2200 L2308 548" },
      "dao-7": { y: 772, joinX: 2375, bendX: 2155, d: "M2085 772 H2155 L2375 548" },
      "dao-8": { y: 866, joinX: 2498, bendX: 2305, d: "M2085 866 H2305 L2498 548" },
      "dao-9": { y: 944, joinX: 2580, bendX: 2348, d: "M2085 944 H2348 L2580 548" },
      "dao-10": { y: 1018, joinX: 2665, bendX: 2365, d: "M2085 1018 H2365 L2665 548" },
      "dao-11": { y: 1087, joinX: 2736, bendX: 2382, d: "M2085 1087 H2382 L2736 548" }
    },
    trackStartY: {
      "jakk-i": 143, "jakk-ii": 207, "jakk-iii": 269, "jakk-iv": 341,
      "jakk-v": 411, "jakk-vi": 515, "jakk-vii": 608, "jakk-viii": 675,
      "jakk-ix": 744, "jakk-x": 811, "jakk-xi": 879
    },
    railY: {
      "jakk-i": 143, "jakk-ii": 207, "jakk-iii": 269, "jakk-iv": 341,
      "jakk-v": 411, "jakk-vi": 475, "jakk-vii": 548, "jakk-viii": 608,
      "jakk-ix": 675, "jakk-x": 744, "jakk-xi": 811
    },
    cabinY: { L144: 341, L124: 411, L104: 475, L44A: 675 }
  }
};


// Daftar KA langsir GAPEKA 2026 (berlaku mulai 1 Desember 2026).
// Sumber: Jadwal KA Stasiun Jakarta Kota GAPEKA 2026.
// R: time = jam datang di JAKK, dao = jam tiba di DAO.
// L: time = jam dinas lok, jakk = jam berangkat dari JAKK, ket = LD (lok dinas) / LL.
window.KA_LIST = [
  { type: "R", code: "R53", name: "BRAWIJAYA", relasi: "ML-GMR", time: "00:19", dao: "00:32" },
  { type: "R", code: "R25", name: "MURIA", relasi: "SMT-GMR", time: "01:01", dao: "01:14" },
  { type: "R", code: "R127", name: "PANGANDARAN", relasi: "SDR-GMR", time: "01:33", dao: "01:46" },
  { type: "R", code: "R71F", name: "PURWOJAYA", relasi: "CP-GMR", time: "02:59", dao: "03:12" },
  { type: "R", code: "R49", name: "GAJAYANA", relasi: "ML-GMR", time: "03:47", dao: "04:00" },
  { type: "R", code: "R15", name: "ARGO DWIPANGGA", relasi: "SLO-GMR", time: "03:57", dao: "04:10" },
  { type: "R", code: "R19", name: "MURIA", relasi: "SMT-GMR", time: "04:16", dao: "04:29" },
  { type: "R", code: "R3", name: "ANGGREK", relasi: "SBI-GMR", time: "04:47", dao: "05:00" },
  { type: "R", code: "R41", name: "PANDALUNGAN", relasi: "JR-GMR", time: "05:14", dao: "05:27" },
  { type: "R", code: "R57", name: "SEMBRANI", relasi: "SBI-GMR", time: "06:20", dao: "06:33" },
  { type: "R", code: "R125", name: "BATAVIA", relasi: "SLO-GMR", time: "06:39", dao: "06:52" },
  { type: "R", code: "R61", name: "MANAHAN", relasi: "SLO-GMR", time: "06:56", dao: "07:09" },
  { type: "R", code: "R51", name: "BRAWIJAYA", relasi: "ML-GMR", time: "09:47", dao: "10:00" },
  { type: "R", code: "R17", name: "MURIA", relasi: "SMT-GMR", time: "11:23", dao: "11:36" },
  { type: "R", code: "R133", name: "PARAHYANGAN", relasi: "BD-GMR", time: "14:08", dao: "14:21" },
  { type: "R", code: "R29", name: "TAKSAKA", relasi: "YK-GMR", time: "15:23", dao: "15:36" },
  { type: "R", code: "R137", name: "PARAHYANGAN", relasi: "BD-GMR", time: "15:40", dao: "15:53" },
  { type: "R", code: "R13", name: "ARGO LAWU", relasi: "SLO-GMR", time: "15:57", dao: "16:10" },
  { type: "R", code: "R55", name: "SEMBRANI", relasi: "SBI-GMR", time: "16:15", dao: "16:28" },
  { type: "R", code: "R1", name: "ANGGREK", relasi: "SBI-GMR", time: "16:40", dao: "16:53" },
  { type: "R", code: "R59", name: "MANAHAN", relasi: "SLO-GMR", time: "18:28", dao: "18:41" },
  { type: "R", code: "R35", name: "ARGO ANJASMORO", relasi: "SBI-GMR", time: "19:05", dao: "19:18" },
  { type: "R", code: "R45", name: "PANDALUNGAN 2", relasi: "JR-GMR", time: "21:23", dao: "21:36" },
  { type: "R", code: "R33", name: "TAKSAKA", relasi: "YK-GMR", time: "22:22", dao: "22:35" },
  { type: "L", code: "L54", name: "BRAWIJAYA", relasi: "GMR-ML", time: "03:59", jakk: "04:56", ket: "LL" },
  { type: "L", code: "L130", name: "PAPANDAYAN", relasi: "GMR-GRT", time: "04:14", jakk: "05:07", ket: "LD" },
  { type: "L", code: "L26", name: "MURIA", relasi: "GMR-SMT", time: "04:59", jakk: "05:49", ket: "LL" },
  { type: "L", code: "L132", name: "PARAHYANGAN", relasi: "GMR-BD", time: "05:09", jakk: "06:05", ket: "LD" },
  { type: "L", code: "L64F", name: "PURWOJAYA", relasi: "GMR-CP", time: "05:24", jakk: "06:25", ket: "LD" },
  { type: "L", code: "L32", name: "TAKSAKA", relasi: "GMR-YK", time: "05:29", jakk: "06:40", ket: "LD" },
  { type: "L", code: "L20", name: "MURIA", relasi: "GMR-SMT", time: "05:48", jakk: "06:53", ket: "LD" },
  { type: "L", code: "L138", name: "PARAHYANGAN", relasi: "GMR-BD", time: "06:05", jakk: "07:05", ket: "LD" },
  { type: "L", code: "L2", name: "ANGGREK", relasi: "GMR-SBI", time: "06:40", jakk: "07:24", ket: "LD" },
  { type: "L", code: "L16", name: "ARGO DWIPANGGA", relasi: "GMR-SLO", time: "06:40", jakk: "07:53", ket: "LD" },
  { type: "L", code: "L56", name: "SEMBRANI", relasi: "GMR-SBI", time: "07:04", jakk: "08:21", ket: "LD" },
  { type: "L", code: "L46", name: "PANDALUNGAN 2", relasi: "GMR-JR", time: "07:45", jakk: "08:41", ket: "LD" },
  { type: "L", code: "L126", name: "BATAVIA", relasi: "GMR-SLO", time: "08:08", jakk: "09:12", ket: "LD" },
  { type: "L", code: "L60", name: "MANAHAN", relasi: "GMR-SLO", time: "09:08", jakk: "10:13", ket: "LD" },
  { type: "L", code: "L18", name: "MURIA", relasi: "GMR-SMT", time: "15:14", jakk: "16:07", ket: "LL" },
  { type: "L", code: "L52", name: "BRAWIJAYA", relasi: "GMR-ML", time: "15:44", jakk: "16:47", ket: "LL" },
  { type: "L", code: "L58", name: "SEMBRANI", relasi: "GMR-SBI", time: "16:56", jakk: "18:10", ket: "LL" },
  { type: "L", code: "L50", name: "GAJAYANA", relasi: "GMR-ML", time: "17:50", jakk: "18:47", ket: "LD" },
  { type: "L", code: "L4", name: "ANGGREK", relasi: "GMR-SBI", time: "18:18", jakk: "19:30", ket: "LL" },
  { type: "L", code: "L14", name: "ARGO LAWU", relasi: "GMR-SLO", time: "18:57", jakk: "20:08", ket: "LD" },
  { type: "L", code: "L42", name: "PANDALUNGAN", relasi: "GMR-JR", time: "19:39", jakk: "20:38", ket: "LD" },
  { type: "L", code: "L34", name: "TAKSAKA", relasi: "GMR-YK", time: "20:19", jakk: "21:33", ket: "LD" },
  { type: "L", code: "L62", name: "MANAHAN", relasi: "GMR-SLO", time: "21:18", jakk: "22:11", ket: "LL" },
  { type: "L", code: "L36", name: "ARGO ANJASMORO", relasi: "GMR-SBI", time: "22:11", jakk: "23:02", ket: "LL" }
];

/*
 * KA TAMBAHAN / FAKULTATIF NATARU (tampil di tab "KA Nataru", terpisah dari GAPEKA reguler).
 * Nomor ganjil = R (kedatangan, langsir rangkaian), nomor genap = L (lok dinas).
 * Format sama dengan KA_LIST: R memakai time (datang) dan dao (tiba DAO),
 * L memakai time (dinas lok), jakk (berangkat JAKK) dan ket (LL/LD).
 * KA yang ditambah lewat tombol "+ Tambah KA Nataru" tersimpan di perangkat masing-masing.
 */
window.KA_NATARU = [
  { type: "R", code: "R79F", name: "GAJAYANA FAKULTATIF", relasi: "ML-GMR", time: "09:35", dao: "09:48" },
  { type: "R", code: "R75F", name: "BOROBUDUR", relasi: "LPN-GMR", time: "14:21", dao: "14:34" },
  { type: "L", code: "L76F", name: "BOROBUDUR", relasi: "GMR-LPN", time: "15:44", jakk: "16:33", ket: "LD" },
  { type: "L", code: "L80F", name: "GAJAYANA FAKULTATIF", relasi: "GMR-ML", time: "22:41", jakk: "23:35", ket: "LD" },
  /* Jam PERKIRAAN dari Pantauan Stamformasi Daop 1 tanggal 20-12-2026 (stabling DAO).
   * PDF hanya memuat jam di Gambir, jadi jam JAKK dihitung dari selisih rata-rata
   * 26 KA reguler: datang JAKK = datang GMR + 25 menit, tiba DAO = datang JAKK + 13,
   * brkt JAKK = brkt GMR - 25 menit, dinas lok = brkt JAKK - 60 menit.
   * Ganti dengan jam GAPEKA/maklumat bila sudah ada, lalu hapus "perkiraan: true". */
  // 7005 datang GMR 17:01 -> dinas keluar sebagai 7006 (brkt GMR 22:50)
  { type: "R", code: "R7005", name: "TAMBAHAN YK-GMR", relasi: "YK-GMR", time: "17:26", dao: "17:39", perkiraan: true },
  { type: "L", code: "L7006", name: "TAMBAHAN GMR-YK", relasi: "GMR-YK", time: "21:25", jakk: "22:25", ket: "-", perkiraan: true },
  // 7001 datang GMR 14:56 -> rangkaian keluar sebagai KA 80F Gajayana Fakultatif
  { type: "R", code: "R7001", name: "KA PNP TAMBAHAN", relasi: "EX KA 7001 (JADI 80F)", time: "15:21", dao: "15:34", perkiraan: true },
  // 7002 Sembrani Tambahan brkt GMR 14:30, rangkaian ex KA 79F
  { type: "L", code: "L7002", name: "SEMBRANI TAMBAHAN", relasi: "GMR-SBI", time: "13:05", jakk: "14:05", ket: "-", perkiraan: true }
];

/*
 * LANGSIR KRL (tab "KRL"). Pola tetap, tidak perlu isi jalur.
 * steps: [dari, ke] untuk tiap gerakan. Titik "JAKK x" dicetak "JALUR x" di kalimat perintah.
 * Sinyal dan wesel belum ada datanya: kolom keterangan dicetak kosong untuk diisi tangan.
 * time boleh dikosongkan (""); isi "HH:MM" bila jam langsirnya sudah ada.
 */
window.KA_KRL = [
  { type: "K", code: "2263", name: "KRL", relasi: "LANGSIR KRL", time: "", steps: [["JAKK VII", "L144"], ["L144", "JAKK VI"]] },
  { type: "K", code: "2202", name: "KRL", relasi: "LANGSIR KRL", time: "", steps: [["JAKK VI", "L144"], ["L144", "JAKK VII"]] }
];

/*
 * ATURAN JALUR JAKK untuk "Rencana jalur" (tempel daftar di Mode Pengembang).
 * - KA yang namanya memuat salah satu kata di jalurIX: rangkaian selalu di jalur IX
 *   (form R: asal rangkaian; form L dinas: rangkaian kembali ke JAKK).
 * - KA lain dipilih acak tapi tetap untuk tanggal + KA yang sama (sama di semua PC):
 *   rangkaian di salah satu rangkaianLain, lok mantan di salah satu lokMantan.
 */
window.PLAN_RULES = {
  jalurIX: ["SEMBRANI", "PANDALUNGAN"],
  rangkaianLain: ["JAKK VIII", "JAKK IX"],
  lokMantan: ["JAKK VII", "JAKK VIII"]
};
