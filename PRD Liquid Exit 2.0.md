# PRD Ebb

29 Dec 2026 · @nu

Ebb (konsep Liquid Exit 2.0) adalah pasar exit instan untuk saham dana RWA tertokenisasi di Stellar: pemilik menjual sahamnya untuk USDC dalam hitungan detik, di NAV dikurangi diskon yang ditentukan persaingan penyedia likuiditas (LP), tanpa utang dan tanpa likuidasi. Versi hackathon berjalan di Stellar testnet untuk Stellar Hacks: Full Orbit, dengan target submit Jumat 1 Jan 2027 pukul 20.00 WIB (tenggat resmi Sabtu 2 Jan 00.00 WIB). Riset dan alasan pemilihan ide ada di [Riset ide menang Stellar Hacks: Full Orbit](https://claude.ai/artifact/4qiQAjuK3TrwwqjfmrnwJN).

## Masalah dan kenapa sekarang

Dana tokenisasi bisa dipindahkan 24/7, tapi uangnya baru bisa ditarik saat issuer buka. Redemption biasanya diproses di hari kerja dengan siklus T+1 atau lebih, jadi treasury yang butuh USDC Sabtu malam harus menunggu sampai Senin.

- **Skalanya besar:** RWA di Stellar lebih dari $5 miliar per November 2026, dengan Spiko SAFO di atas $1,6 miliar ([laporan Q3 SDF](https://stellar.org/blog/foundation-news/q3-2026-the-rail-put-to-work)).
- **Hampir tidak dipakai di DeFi:** pinjaman berbasis RWA di Templar sekitar $23 juta, kurang dari 1% ([Sentora](https://sentora.com/research/articles/stellar-the-blockchain-wall-street-was-quietly-waiting-for)). Tab Ideas Full Orbit meminta “a clean way to exit one”.
- **Permintaan exit instan terbukti:** di Ethereum, Circle menjual “near-instant redemptions” untuk USYC sebagai layanan berbayar terpisah ([Circle](https://www.circle.com/blog/the-advantages-of-tokenized-money-market-funds)).
- **Jeda terpanjang di luar jam kerja:** token dana bisa dipindahkan 24/7, sementara redemption mengikuti jam kerja issuer, jadi jeda terpanjang terjadi di akhir pekan dan hari libur.

## Kenapa desain ini kuat di kasus nyata

- **Penjual benar-benar keluar:** tidak ada utang, LTV, atau likuidasi setelah exit. Risiko keterlambatan pindah ke LP yang dibayar untuk menanggungnya.
- **Mengikuti aturan aset teregulasi:** dana diperlakukan sebagai aset allowlist dengan clawback sejak testnet, penjual dan LP harus pemegang sah, dan alur persetujuan issuer (SEP-8) didukung.
- **Menguntungkan issuer, bukan menyaingi:** Ebb adalah pembeli sekunder yang patuh dan tetap menebus lewat jalur issuer, jadi issuer mendapat likuiditas 24/7 untuk dananya tanpa mengubah operasinya.
- **Harga dengan alasan ekonomi:** diskon = biaya waktu + premi risiko + utilisasi + cadangan, bukan angka karangan.
- **Tahan gagal:** median NAV bertanda tangan, pemutus otomatis, dana cadangan, urutan penanggung kerugian yang jelas, dan pemulihan kalau issuer membayar terlambat.
- **Siap dipakai institusi:** pembayaran ke alamat muxed untuk custodian dan exchange, keluar langsung ke chain lain lewat CCTP, admin multisig dengan timelock, dan SDK untuk wallet dan aplikasi treasury.
- **Penjual selalu mendapat jalan terbaik:** exit router menunjukkan kapan lebih baik menunggu issuer daripada memakai Ebb.

## Pengguna, tujuan dan non-tujuan

Ada dua sisi pasar, dan versi hackathon harus memperlihatkan keduanya bekerja.

| Peran | Siapa | Yang dibutuhkan |
| --- | --- | --- |
| Penjual (seller) | Treasury perusahaan, fintech, DAO, atau individu ter-KYC yang memegang saham dana pasar uang tertokenisasi | USDC sekarang, termasuk di luar jam kerja issuer, dengan harga yang jelas sebelum menandatangani |
| Penyedia likuiditas (LP) | Market maker, dana kredit kripto, atau penyedia likuiditas milik issuer | Imbal dari diskon exit, dengan risiko yang terlihat dan terbatas per tingkatan |
| Issuer (pasif di versi hackathon) | Pengelola dana, di demo diganti `mock_issuer` | Redemption berjalan seperti biasa, vault hanyalah pemegang yang di-allowlist |
| Juri hackathon | Developer SDF yang meng-clone dan menjalankan repo | Mencoba dalam 10 detik tanpa wallet, bisa mengecek setiap klaim on-chain |

**Tujuan versi hackathon:**

1. Exit end to end di testnet: kuotasi → exit → USDC diterima → klaim → settle oleh issuer → LP menerima pokok + diskon.
2. Semua penjaga bekerja dan dibuktikan dengan tes adversarial plus transaksi gagal di testnet.
3. Juri bisa mencoba tanpa wallet, dan setiap angka di layar punya link transaksi.
4. Repo bisa dijalankan dengan satu perintah, README jujur soal apa yang tiruan.
5. USDC hasil exit bisa langsung dikirim ke Base Sepolia lewat Circle CCTP.

**Non-tujuan (sengaja tidak dibuat):**

- Integrasi dengan issuer asli atau dana asli di mainnet.
- KYC pengguna sungguhan (di demo diwakili allowlist).
- Lelang tertutup atau order book penuh untuk LP; cukup 3 tingkatan kuotasi.
- Pinjaman, leverage, atau apa pun yang membuat pengguna berutang.
- Token tata kelola, imbalan token, atau airdrop.
- Audit keamanan; README menyatakan belum diaudit.

## User stories

Setiap story punya kriteria terima yang bisa dicek juri di testnet.

| # | Sebagai | Saya ingin | Kriteria terima |
| --- | --- | --- | --- |
| S1 | Penjual | melihat berapa USDC yang saya terima sebelum menandatangani | Kuotasi menampilkan NAV median, sumber NAV, diskon per komponen, USDC diterima, dan berlaku 60 detik |
| S2 | Penjual | menjual saham dana di luar jam kerja issuer | Exit berhasil kapan pun vault punya likuiditas; layar menampilkan hitung mundur ke jam buka issuer |
| S3 | Penjual | dilindungi dari perubahan harga setelah kuotasi | Transaksi gagal kalau USDC di bawah `min_usdc_out` |
| S4 | Penjual | menerima USDC di chain lain | Pilihan “Base” membakar USDC lewat CCTP dan menampilkan tx di Base Sepolia |
| S5 | Penjual | mencoba tanpa wallet atau seed phrase | Mode demo dan mode passkey sama-sama bisa menyelesaikan exit |
| L1 | LP | menyetor USDC ke tingkatan diskon pilihan saya | Setoran menghasilkan saham tingkatan; dashboard menampilkan porsi saya |
| L2 | LP | melihat ke mana uang saya dipakai | Setiap klaim mencatat tingkatan dan jumlah yang mendanainya |
| L3 | LP | menerima pokok + diskon saat issuer membayar | `settle` menaikkan nilai saham tingkatan sesuai porsi klaim |
| L4 | LP | tahu risiko kalau issuer gagal | Klaim gagal hanya mengurangi nilai tingkatan yang mendanainya, dan exit baru untuk dana itu berhenti |
| L5 | LP | menarik USDC yang tidak sedang dipakai | Penarikan hanya dari USDC tersedia; USDC di klaim berjalan terkunci |
| J1 | Juri | mengecek bahwa penjaga benar-benar bekerja | Halaman Proof memicu penolakan dan menampilkan tx gagal dengan kode error |
| J2 | Juri | menjalankan semuanya dari repo | `README` berisi satu perintah demo dan daftar contract ID |

## Layar (ringkas)

Frontend sengaja tipis dan hanya memanggil SDK. Copy UI dalam bahasa Inggris.

| Rute | Isi | Panggilan SDK utama |
| --- | --- | --- |
| `/` | Hero “Your fund closes on weekends. Your exit doesn’t.”, hitung mundur ke jam buka issuer, diskon exit sekarang, strip bukti | `quoteExit`, `getStats` |
| `/exit` | Pilih dana dan jumlah, panel kuotasi 60 detik, konfirmasi, tanda terima dengan tx hash | `quoteExit`, `exit`, `exitToChain` |
| `/earn` | 3 tingkatan LP, setor dan tarik, klaim yang didanai | `getTiers`, `depositLp`, `withdrawLp` |
| `/claims/[id]` | Garis waktu klaim dengan tx hash tiap langkah | `getClaim`, `listClaims` |
| `/proof` | Contract ID, tabel real vs simulated, guard lab yang memicu transaksi gagal | `getDeployment`, `triggerGuard` |

Modal koneksi menawarkan mode demo (signer server, tanpa wallet), passkey lewat Smart Account Kit, dan Freighter/Varial lewat Stellar Wallets Kit.

## Arsitektur

![Diagram: Semua uang lewat exit\_vault; server hanya membaca dan memanggil kontrak (arsitektur Ebb · off-chain, 5 kontrak, 2 token, 1 chain tujuan)](images/chart-043b71d62435a517.png)

+ Off-chain (web di Vercel, server Rust dan Postgres di Fly.io atau Railway)
  + Web (Next.js) · SDK + API, update live
  + ebb-server (Rust) · API, indexer, keeper
  + Postgres 16 · Salinan baca, antrean job
  + @ebb/sdk di browser, crate ebb-chain + ebb-math di server
+ Stellar testnet (Protocol 30)
  + oracle\_guard · Median NAV bertanda tangan
  + fund\_registry · Issuer pinning, daftar LP
  + exit\_vault (highlighted) · Kuotasi, exit, exit order · 3 tingkatan LP + cadangan · Settle, default, recover · Pemutus otomatis
  + mock\_issuer · Antrean redemption, tiruan
  + cctp\_router · Burn USDC lewat CCTP
  + USDC (SAC) · Testnet asli Circle
  + LXF fund (SAC) · Tiruan, allowlist + clawback
+ Base Sepolia · USDC di-mint oleh Circle
+ Web (Next.js) → ebb-server (Rust)
+ ebb-server (Rust) ↔ Postgres 16
+ @ebb/sdk di browser, crate ebb-chain + ebb-math di server → exit\_vault
+ exit\_vault → oracle\_guard
+ exit\_vault → fund\_registry
+ exit\_vault → mock\_issuer
+ exit\_vault → cctp\_router
+ exit\_vault ↔ USDC (SAC)
+ exit\_vault ↔ LXF fund (SAC)
+ cctp\_router → Base Sepolia: CCTP
+ Web (Next.js) — @ebb/sdk di browser, crate ebb-chain + ebb-math di server
+ ebb-server (Rust) — @ebb/sdk di browser, crate ebb-chain + ebb-math di server

Semua perpindahan uang terjadi di dalam `exit_vault`: web, API dan keeper hanya memanggil kontrak lewat `@ebb/sdk`, dan USDC hasil exit bisa diteruskan ke Base Sepolia lewat CCTP.

## Tech stack

Semua versi mengikuti halaman Resources Full Orbit: jaringan memakai Protocol 30, dengan Stellar CLI 30.0.1, Soroban Rust SDK 30.0.0, dan JavaScript SDK 17.4.0 di Node 22.12 atau lebih baru ([Resources](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/resources)).

| Lapisan | Pilihan | Alasan |
| --- | --- | --- |
| Kontrak | Rust + `soroban-sdk` 30.0.0, OpenZeppelin Contracts for Stellar (access control, pausable, fungible token) | Standar ekosistem, mengurangi kode keamanan buatan sendiri |
| Token USDC | USDC testnet resmi Circle (Stellar Asset Contract) | Kaki pembayaran asli, bukan tiruan, dan dipakai CCTP |
| Token dana | Aset klasik `LXF` dengan flag auth required + clawback, dibungkus Stellar Asset Contract | Meniru cara dana RWA asli diterbitkan (allowlist), jadi jalan ke mainnet realistis |
| Trustline vault | Kontrak vault membuat trustline sendiri (Protocol 26) | Vault bisa memegang aset allowlist seperti pemegang biasa |
| Oracle NAV | Kontrak `oracle_guard` dengan 3 reporter bertanda tangan (issuer + 2 independen, tiruan) | Median tahan satu sumber nakal; di mainnet reporter diganti feed issuer dan oracle seperti RedStone atau Chainlink |
| Wallet | Mode demo (server signer), Smart Account Kit dengan passkey, Stellar Wallets Kit untuk Freighter/Varial | Juri bisa mencoba tanpa wallet; pengguna nyata tanpa seed phrase |
| Biaya | OpenZeppelin Relayer (Channels) untuk transaksi passkey | Pengguna tidak perlu XLM |
| Lintas chain | Circle CCTP: `TokenMessengerMinter` testnet + wrapper `approve_and_deposit` dari repo demo resmi, tujuan Base Sepolia (domain 6) lewat Forwarding Service | Didukung resmi di testnet, ada contoh kode |
| Frontend | Next.js (App Router) + TypeScript + Tailwind, TanStack Query, binding TypeScript hasil `stellar contract bindings typescript` (Scaffold Stellar) | Stack yang paling kamu kuasai, binding bertipe dari kontrak |
| Backend | Rust: axum + tokio, sqlx, stellar-rpc-client dan stellar-xdr; satu binary untuk API, indexer dan keeper | Satu bahasa dengan kontrak dan berbagi crate matematika yang sama |
| Data dan event | RPC `getEvents` diindeks ke Postgres 16, live ke UI lewat SSE | Riwayat tidak hilang setelah masa simpan RPC, grafik bisa dibuat |
| Keeper | Worker Rust dengan antrean job di Postgres: kirim NAV tiap jam, `fulfill` redemption yang jatuh tempo, `settle` klaim | Demo tetap hidup saat juri membuka beberapa hari kemudian |
| Deploy | Skrip `scripts/deploy.ts` dengan Stellar CLI, hasil ke `deployments/testnet.json`; nama kontrak di Stellar Registry | Satu sumber contract ID untuk UI dan README |
| CI | GitHub Actions: `cargo fmt`, `cargo clippy`, `cargo test`, build Wasm, tes server dengan Postgres, end to end di jaringan lokal, typecheck dan tes smoke Playwright | Bukti kualitas kode untuk kriteria Code quality |
| Hosting | Web di Vercel; server Rust di Fly.io atau Railway dengan Postgres terkelola | Link live |

## Desain ekonomi

Diskon Ebb bukan angka tetap: ia adalah jumlah empat komponen yang masing-masing punya alasan ekonomi, sehingga harga tetap masuk akal di pasar sungguhan dan LP dibayar sesuai risiko yang ditanggung.

```latex
d = d_{waktu} + d_{risiko} + d_{utilisasi} + d_{protokol}
```

| Komponen | Rumus | Alasan |
| --- | --- | --- |
| Waktu | suku bunga USDC × hari tunggu / 365 | Biaya modal LP selama menunggu issuer membayar. Suku bunga diambil dari bunga suplai USDC di Blend agar mengikuti pasar |
| Risiko | premi tingkatan LP: 5, 12 atau 25 bps | Kompensasi kalau redemption terlambat atau gagal; tingkatan termahal menanggung klaim yang paling sulit diisi |
| Utilisasi | 0 di bawah utilisasi 70%, naik linear sampai +50 bps di 100% | Mencegah vault terkuras habis dan menarik LP baru saat permintaan tinggi, seperti kurva bunga di protokol pinjaman |
| Protokol | 1 bps | Masuk ke dana cadangan yang menanggung kerugian pertama |

**Contoh (ilustrasi, bukan angka pasar):** seseorang menjual 1.000.000 saham dana dengan NAV 1,0000 pada Sabtu pukul 02.00 WIB. Issuer baru membayar sekitar 3,3 hari kemudian. Dengan bunga USDC 5% per tahun: waktu ≈ 4,5 bps, risiko tingkatan 1 = 5 bps, utilisasi 0, protokol 1 bps, total 10,5 bps. Penjual menerima 998.950 USDC dalam satu transaksi. LP menerima 950 USDC dan cadangan 100 USDC saat issuer membayar.

**Urutan penanggung kerugian kalau issuer gagal membayar:**

1. Dana cadangan protokol (dari komponen protokol).
2. Tingkatan LP yang mendanai klaim itu, proporsional sesuai porsinya.
3. Tidak pernah tingkatan lain, dan tidak pernah penjual (penjual sudah keluar).

**Pemulihan:** terlambat bukan berarti hilang. Kalau issuer membayar setelah klaim ditandai gagal, `recover` mengembalikan dana ke cadangan dan tingkatan yang sudah menanggung kerugian, dalam urutan terbalik.

## Exit router dan exit order

Penjual selalu ditunjukkan jalan keluar terbaik, bukan hanya jalan milik Ebb. SDK menghitung tiga pilihan dan merekomendasikan yang memberi USDC terbanyak untuk waktu yang dibutuhkan:

| Jalur | Sumber harga | Kapan menang |
| --- | --- | --- |
| Ebb sekarang | `quote_exit` di kontrak | Butuh USDC sekarang, terutama di luar jam kerja issuer |
| Pasar on-chain | Jalur jual SDEX dan AMM lewat Horizon, kuotasi agregator Soroswap | Jarang untuk dana allowlist, tapi dicek agar penjual tidak pernah dirugikan |
| Tunggu redemption issuer | NAV penuh, tanpa diskon | Penjual tidak butuh USDC sebelum jadwal issuer |

**Exit order:** kalau likuiditas LP belum cukup, penjual tidak ditolak begitu saja. Ia bisa memasang exit order dengan diskon maksimum dan tanggal kedaluwarsa; saham dana dikunci di kontrak, dan order otomatis terisi begitu ada setoran LP baru atau klaim lama lunas. Order bisa dibatalkan kapan pun sebelum terisi.

## Kepatuhan untuk aset teregulasi

Dana RWA asli adalah aset teregulasi, jadi Ebb dirancang mengikuti aturan aset itu sejak testnet, bukan ditambal belakangan.

- **Token dana seperti aslinya:** aset klasik dengan flag auth required, auth revocable dan clawback, dibungkus Stellar Asset Contract. Hanya alamat yang diotorisasi issuer yang bisa memegangnya, termasuk vault Ebb.
- **Penjual harus pemegang sah:** vault memanggil `authorized(seller)` pada Stellar Asset Contract dana sebelum menerima saham, dan menolak dengan error yang jelas kalau tidak.
- **LP harus diizinkan:** `fund_registry` menyimpan daftar LP yang lolos KYC; di mainnet daftar ini diisi oleh entitas berlisensi yang menjalankan Ebb.
- **Admin aset sebagai kontrak kepatuhan:** issuer bisa memindahkan admin Stellar Asset Contract ke kontrak kepatuhan dengan pola SAC Admin Generic dari OpenZeppelin, yang memutuskan setiap `set_authorized` dan `clawback` ([dokumentasi OpenZeppelin](https://docs.openzeppelin.com/stellar-contracts/tokens/fungible/sac-admin-generic)). Testnet Ebb memakai pola ini untuk dana LXF.
- **Aset dengan persetujuan per transaksi (SEP-8):** untuk issuer yang memakai server persetujuan, SDK mengirim transaksi ke server issuer untuk disetujui sebelum dikirim ke jaringan. Registry menyimpan apakah dana memakai alur ini.
- **Risiko clawback:** issuer bisa menarik kembali saham dana dari vault, misalnya karena perintah pengadilan. Kontrak membandingkan saldo dana di vault dengan catatannya; kalau saldo lebih kecil, siapa saja bisa memanggil `mark_clawed_back`, dana dijeda, dan kerugian mengikuti urutan penanggung kerugian di atas.
- **Pembayaran ke custodian dan exchange:** `exit` menerima `MuxedAddress` (Protocol 30), jadi custodian bisa menerima USDC untuk banyak nasabah di satu alamat kontrak dengan ID per nasabah.

## Antarmuka kontrak dan state

Ada 7 kontrak, termasuk fund\_admin yang menjadi admin aset dana LXF dengan pola SAC Admin Generic. Semua angka uang memakai `i128` dalam stroop (7 desimal), semua bps memakai `u32`, dan semua waktu memakai detik ledger.

### `exit_vault`

```rust
// LP (hanya alamat di daftar LP fund_registry)
fn deposit_lp(env, lp: Address, tier: u32, usdc: i128) -> i128;           // mengembalikan saham tingkatan
fn withdraw_lp(env, lp: Address, tier: u32, shares: i128) -> i128;         // hanya dari USDC tersedia

// Penjual
fn quote_exit(env, fund: Address, shares: i128) -> Quote;                  // read-only
fn exit(env, seller: Address, fund: Address, shares: i128,
        min_usdc_out: i128, quote_expiry: u64, to: MuxedAddress) -> u64;   // claim_id; to bisa alamat W/M
fn exit_to_chain(env, seller: Address, fund: Address, shares: i128,
        min_usdc_out: i128, quote_expiry: u64,
        domain: u32, recipient: BytesN<32>) -> u64;                        // CCTP ke chain lain
fn place_exit_order(env, seller: Address, fund: Address, shares: i128,
        max_discount_bps: u32, expires_at: u64) -> u64;                    // saham dikunci di kontrak
fn cancel_exit_order(env, seller: Address, order_id: u64);
fn fill_exit_order(env, order_id: u64) -> u64;                             // siapa saja, saat likuiditas cukup

// Baca
fn get_claim(env, claim_id: u64) -> Claim;
fn get_order(env, order_id: u64) -> ExitOrder;
fn get_tier(env, tier: u32) -> Tier;
fn lp_shares(env, lp: Address, tier: u32) -> i128;
fn reserve_balance(env) -> i128;

// Siklus klaim (siapa saja boleh memanggil; kontrak yang memeriksa syarat)
fn settle(env, claim_id: u64);                 // setelah issuer membayar
fn mark_default(env, claim_id: u64);           // setelah jatuh tempo + masa tenggang
fn recover(env, claim_id: u64);                // issuer membayar setelah default
fn mark_clawed_back(env, fund: Address);       // saldo dana vault < catatan

// Admin: smart account multisig, perubahan berisiko lewat timelock
fn set_tier(env, tier: u32, risk_bps: u32);
fn set_curve(env, kink_bps: u32, max_util_bps: u32, protocol_bps: u32);
fn pause(env, fund: Address);  fn unpause(env, fund: Address);
fn propose_upgrade(env, wasm_hash: BytesN<32>);  fn execute_upgrade(env);  // timelock 48 jam di mainnet
```

**State:** `Tier { bps, total_shares, usdc_available, usdc_outstanding, realized_loss }`, `LpShares(lp, tier) -> i128`, `Claim(id) -> Claim`, `NextClaimId`, `FundOutstanding(fund) -> i128`, `Paused(fund) -> bool`, `Admin`.

**Event:** `exit`, `claim_created`, `settled`, `defaulted`, `lp_deposit`, `lp_withdraw`, `paused`.

### `oracle_guard`

```rust
fn set_signers(env, fund: Address, keys: Vec<BytesN<32>>, min_signers: u32);  // admin, lewat timelock
fn submit_nav(env, fund: Address, report: NavReport, sigs: Vec<NavSig>);        // siapa saja boleh relay
fn nav(env, fund: Address) -> NavReading;                                     // gagal kalau tidak aman
```

**Aturan `nav`:** setiap laporan NAV ditandatangani ed25519 oleh penanda tangan terdaftar (issuer dan pengirim data independen) atas `(network_id, fund, nav, ts, seq)`, dan kontrak memverifikasinya dengan `env.crypto().ed25519_verify`. Karena tanda tangan yang dicek, bukan pengirim transaksi, siapa saja (termasuk keeper) boleh mengirim laporannya. Laporan ditolak kalau tanda tangan salah, `seq` tidak naik, umurnya lebih dari 24 jam, atau lompatannya lebih dari 2% dari laporan sebelumnya. `nav` memakai median dari laporan segar, butuh minimal `min_signers`, dan gagal kalau ada 2 sumber yang menyimpang lebih dari 1% dari median.

### `fund_registry`

```rust
fn register_fund(env, fund: Address, config: FundConfig);                // admin
fn fund_config(env, fund: Address) -> FundConfig;                         // gagal kalau tidak terdaftar
```

`FundConfig { token: Address, issuer: Address, issuer_queue: Address, max_outstanding: i128, max_per_tx: i128, settle_lag_secs: u64, grace_secs: u64, open_hours_utc: (u32, u32), open_weekdays: u32 }`.

### `mock_fund` dan `mock_issuer` (berlabel simulated)

- `mock_fund`: aset klasik `LXF` dengan auth required, dibungkus Stellar Asset Contract. Skrip setup meng-allowlist vault, akun demo, dan antrean issuer.
- `mock_issuer`: `request_redemption(from, shares) -> u64` mencatat permintaan; `fulfill(request_id)` mengirim USDC senilai NAV ke vault setelah jeda; `refuse(request_id)` dipakai untuk mendemokan klaim gagal.

### `cctp_router`

- Memakai wrapper `approve_and_deposit` dari repo demo CCTP Stellar untuk memanggil `deposit_for_burn` pada `TokenMessengerMinter` testnet. `exit_vault.exit_to_chain` membayar USDC ke router alih-alih ke penjual.

### Rumus harga di kontrak

- `gross = shares × nav / 10^7` (NAV memakai 7 desimal).
- Diskon dihitung sesuai bagian Desain ekonomi: waktu + risiko tingkatan + utilisasi + protokol, dengan suku bunga USDC dibaca dari konfigurasi yang diperbarui keeper.
- Exit diisi dari tingkatan dengan premi risiko terendah, maksimal 3 porsi per exit agar batas sumber daya transaksi aman.
- Semua perkalian memakai `checked_mul` dan pembagian dibulatkan ke bawah untuk pembayaran penjual dan saham baru LP, ke atas untuk saham yang dibakar saat LP menarik.

### Tipe data on-chain

```rust
#[contracttype] pub struct Quote { pub fund: Address, pub shares: i128, pub nav: i128, pub nav_ts: u64,
    pub fills: Vec<Fill>, pub discount_bps: u32, pub usdc_out: i128, pub wait_secs: u64, pub expires_at: u64 }
#[contracttype] pub struct Fill { pub tier: u32, pub usdc: i128, pub bps: u32 }
#[contracttype] pub struct Claim { pub id: u64, pub fund: Address, pub seller: Address, pub shares: i128,
    pub nav: i128, pub usdc_paid: i128, pub fills: Vec<Fill>, pub redemption_id: u64,
    pub created_at: u64, pub due_at: u64, pub status: ClaimStatus }
#[contracttype] pub enum ClaimStatus { Open, Settled, Defaulted, Recovered, ClawedBack }
#[contracttype] pub struct ExitOrder { pub id: u64, pub seller: Address, pub fund: Address, pub shares: i128,
    pub max_discount_bps: u32, pub expires_at: u64, pub filled_claim: Option<u64> }
#[contracttype] pub struct NavReport { pub fund: Address, pub nav: i128, pub ts: u64, pub seq: u64 }
#[contracttype] pub struct NavSig { pub key: BytesN<32>, pub sig: BytesN<64> }
#[contracttype] pub struct NavReading { pub nav: i128, pub ts: u64, pub sources: u32 }
```

### Kode error

| Kode | Kontrak | Arti |
| --- | --- | --- |
| 100 `NotRegistered` | registry, vault | Dana tidak terdaftar |
| 101 `IssuerMismatch` | registry, vault | Token yang dikirim bukan token kanonik dana itu |
| 102 `FundPaused` | vault | Dana dijeda manual atau oleh pemutus otomatis |
| 200 `NavStale` | oracle | Kurang dari 2 nilai yang lebih muda dari 24 jam |
| 201 `NavStep` | oracle | Lompatan lebih dari 2% dari nilai sebelumnya |
| 202 `NavDisagree` | oracle | Dua sumber menyimpang lebih dari 1% dari median |
| 203 `NotReporter` | oracle | Pengirim bukan reporter terdaftar |
| 300 `QuoteExpired` | vault | `quote_expiry` sudah lewat |
| 301 `Slippage` | vault | `usdc_out` di bawah `min_usdc_out` |
| 302 `CapExceeded` | vault | Melebihi `max_per_tx` atau `max_outstanding` |
| 303 `NoLiquidity` | vault | USDC tersedia di semua tingkatan tidak cukup |
| 400 `ClaimNotDue` | vault | `mark_default` sebelum jatuh tempo + masa tenggang |
| 401 `ClaimClosed` | vault | Klaim sudah `Settled` atau `Defaulted` |
| 402 `NotFulfilled` | vault | `settle` sebelum issuer membayar |
| 500 `Locked` | vault | LP menarik melebihi USDC tersedia |
| 900 `Unauthorized` | semua | Pemanggil tidak punya peran yang dibutuhkan |

**Kode error tambahan:** 103 `SellerNotEligible` (penjual tidak diotorisasi issuer), 104 `LpNotAllowed`, 105 `ClawbackDetected`, 204 `BadSignature`, 205 `SeqNotIncreasing`, 304 `OrderExpired`, 305 `DiscountAboveLimit`, 403 `NotDefaulted` (untuk `recover`), 600 `TimelockActive`.

### Invarian yang diuji

1. Untuk tiap tingkatan: `usdc_available + usdc_outstanding − realized_loss` sama dengan nilai semua saham tingkatan itu.
2. Saldo USDC vault selalu sama dengan jumlah `usdc_available` semua tingkatan ditambah USDC redemption yang sudah diterima tapi belum di-`settle`.
3. `FundOutstanding(fund)` tidak pernah melebihi `max_outstanding`.
4. Satu klaim hanya bisa berpindah `Open → Settled` atau `Open → Defaulted`, sekali.
5. Kerugian klaim gagal hanya mengurangi tingkatan yang tercatat di `fills` klaim itu.
6. Penjual tidak pernah menerima kurang dari `min_usdc_out`.
7. Saham dana yang masuk ke vault langsung diteruskan ke antrean redemption issuer di transaksi yang sama.

**Invarian tambahan:**

- Saldo saham dana di vault selalu sama dengan saham di klaim terbuka + saham di exit order terbuka; kalau lebih kecil, hanya `mark_clawed_back` yang bisa dipanggil.
- Dana cadangan tidak pernah negatif, dan kerugian ke tingkatan hanya terjadi setelah cadangan habis.
- `recover` mengembalikan dana dalam urutan terbalik dari urutan penanggung kerugian, dan total yang dikembalikan tidak melebihi kerugian yang dicatat.

Invarian 1, 2 dan 3 juga diuji dengan fuzzing berbasis properti, mengikuti panduan fuzzing Stellar.

## Detail teknis Soroban

| Topik | Keputusan |
| --- | --- |
| Jenis storage | Instance: admin, alamat kontrak lain, penghitung ID, konfigurasi kurva. Persistent: `Claim`, `ExitOrder`, `Tier`, `LpShares`, `FundOutstanding`, laporan NAV terakhir per penanda tangan. Temporary: tidak dipakai untuk data uang |
| TTL dan arsip | Setiap tulis memperpanjang TTL entri itu sekitar 30 hari; keeper memperpanjang TTL klaim dan order yang masih terbuka setiap hari. Kalau entri sempat diarsipkan, SDK membaca preamble restore dari simulasi RPC dan menjalankan restore otomatis sebelum transaksi utama |
| Otorisasi | `seller.require_auth()` mencakup argumen exit; transfer saham dan USDC adalah sub-invokasi Stellar Asset Contract di dalam pohon otorisasi yang sama, jadi satu tanda tangan cukup. Untuk akun passkey, verifikasinya lewat `__check_auth` smart account OpenZeppelin |
| Re-entrancy | Soroban menolak kontrak memanggil dirinya sendiri secara bersarang; kontrak tetap mengikuti urutan cek → ubah state → panggil kontrak lain |
| Batas sumber daya | Tidak ada perulangan tanpa batas: maksimal 3 porsi per exit, fungsi daftar memakai paginasi, pengisian exit order satu per panggilan |
| Presisi | NAV 7 desimal, uang dalam stroop `i128`, `checked_mul` dan `checked_div`; pembulatan selalu menguntungkan vault agar tidak ada dana yang bisa dikuras lewat pembulatan |
| Serangan inflasi saham | Setiap tingkatan memakai offset saham virtual saat kosong, sehingga setoran pertama tidak bisa dimanipulasi |
| Waktu | Memakai `ledger().timestamp()` dalam detik; timestamp milidetik Protocol 30 tidak dipakai karena dua ledger bisa tutup di detik yang sama |
| Upgrade | Admin adalah smart account multisig; upgrade Wasm lewat `propose_upgrade` lalu `execute_upgrade` setelah timelock, dengan event yang bisa dipantau siapa saja |
| Event | Topik `("ebb", nama_event, fund)` dan data berupa struct bertipe dengan nomor versi skema, agar indexer pihak ketiga bisa membacanya |
| Nama kontrak | Dipublikasikan di Stellar Registry dengan build yang bisa direproduksi, agar sumber kode bisa diverifikasi |

### Ancaman tambahan yang ditangani

- **Front-running kuotasi:** kuotasi berlaku 60 detik dan `min_usdc_out` menjamin penjual tidak menerima lebih sedikit dari yang ia setujui.
- **LP menarik tepat sebelum exit besar:** penarikan hanya dari USDC tersedia; kuotasi dihitung ulang di dalam transaksi exit.
- **Penanda tangan NAV bocor:** butuh minimal 2 tanda tangan sepakat, batas langkah 2%, dan rotasi kunci lewat timelock.
- **Issuer melakukan clawback dari vault:** dideteksi lewat invarian saldo, dana dijeda, kerugian mengikuti urutan penanggung kerugian.
- **Kunci admin bocor:** admin multisig + timelock, sehingga perubahan berbahaya terlihat 48 jam sebelum berlaku di mainnet.

## Struktur monorepo dan packages

Satu repo publik dengan Cargo workspace untuk kontrak dan server, serta pnpm workspaces untuk web dan SDK TypeScript. Semua contract ID mengalir dari satu file, `deployments/testnet.json`, ke server, SDK dan frontend.

```text
ebb/
├─ Cargo.toml                 # workspace: contracts/* + crates/* + server
├─ contracts/                 # soroban-sdk 30.0.0
│  ├─ exit_vault/
│  ├─ oracle_guard/
│  ├─ fund_registry/
│  ├─ fund_admin/             # admin LXF pola SAC Admin Generic: allowlist, clawback
│  ├─ mock_issuer/
│  ├─ cctp_router/            # CCTP ke Base Sepolia
│  └─ test_utils/
├─ crates/
│  ├─ ebb-math/               # no_std, dipakai kontrak dan server
│  ├─ ebb-types/              # error, event, decode ScVal
│  ├─ ebb-chain/              # klien RPC, build dan kirim transaksi
│  ├─ ebb-db/                 # sqlx + migrations/
│  ├─ ebb-api/
│  ├─ ebb-indexer/
│  └─ ebb-keeper/
├─ server/                    # binary ebb-server (api | indexer | keeper | all), Dockerfile
├─ packages/
│  ├─ bindings/               # hasil `stellar contract bindings typescript`
│  ├─ sdk/                    # @ebb/sdk untuk web dan integrator
│  └─ api-types/              # tipe TS dari openapi.json
├─ apps/web/                  # Next.js, memanggil SDK dan API
├─ scripts/                   # setup-testnet, deploy, demo
├─ deployments/testnet.json
├─ docker-compose.yml
├─ .github/workflows/ci.yml
├─ AGENTS.md
└─ README.md
```

**Perintah satu baris:** `docker compose up` menyalakan Postgres, server Rust dan web; `pnpm demo` menjalankan cerita demo langsung ke testnet tanpa Docker.

## Backend: Rust (`server/`)

Backend ditulis dalam Rust, satu bahasa dengan kontrak. Prinsipnya: kontrak memutuskan semua hal tentang uang, sedangkan backend membaca, menyimpan salinan untuk dibaca cepat, dan menjalankan tugas yang siapa saja boleh jalankan. Kalau backend mati, dana tetap aman, dan siapa pun bisa memanggil `settle`, `mark_default` atau `fill_exit_order` sendiri.

### Crate

| Crate | Isi |
| --- | --- |
| `ebb-math` | `no_std`: rumus kuotasi, diskon, pembagian porsi tingkatan, pembulatan. Dipakai kontrak dan server, jadi kuotasi server sama persis dengan kontrak sampai stroop |
| `ebb-types` | Kode error, struct event bertipe dengan versi skema, decode `ScVal` ke struct Rust |
| `ebb-chain` | Klien Soroban RPC (`stellar-rpc-client`, `stellar-xdr`, `stellar-strkey`): simulasi, kirim, tunggu hasil, restore otomatis entri yang diarsipkan, pengelolaan sequence number |
| `ebb-db` | Postgres lewat `sqlx`, dengan query yang dicek saat kompilasi dan migrasi berversi |
| `ebb-api` | `axum` + `tower`: REST, SSE, batas per IP, CORS, dokumen OpenAPI dari `utoipa` |
| `ebb-indexer` | Mengikuti event kontrak ledger demi ledger dan menulis ke Postgres |
| `ebb-keeper` | Penjadwal dan antrean job di Postgres |
| `ebb-server` | Satu binary dengan subcommand `api`, `indexer`, `keeper` atau `all` |

### API (`ebb-server api`)

| Endpoint | Fungsi |
| --- | --- |
| `GET /api/quote?fund&shares` | Simulasi `quote_exit` lewat RPC, dicek silang dengan `ebb-math` |
| `POST /api/demo/exit`, `/api/demo/lp`, `/api/demo/order` | Aksi dengan akun demo testnet, batas jumlah per IP |
| `POST /api/demo/guard/:case` | Transaksi yang sengaja gagal untuk guard lab, mengembalikan tx hash dan kode error |
| `GET /api/claims`, `/api/claims/:id` | Klaim dari Postgres dengan tx hash tiap langkah |
| `GET /api/orders`, `/api/orders/:id` | Exit order dan statusnya |
| `GET /api/funds/:fund/nav` | Laporan NAV terakhir per penanda tangan, umur dan median |
| `GET /api/stats`, `/api/stats/history` | Statistik dan deret harian untuk grafik imbal LP dan diskon |
| `GET /api/stream` | SSE: klaim baru, perubahan status, NAV baru, utilisasi tingkatan |
| `GET /api/deployment` | Isi `deployments/testnet.json` dan hash Wasm |
| `GET /health`, `/metrics`, `/openapi.json` | Kesehatan, metrik Prometheus, dokumen API |

Dokumen OpenAPI dipakai untuk membuat tipe TypeScript bagi web secara otomatis, jadi API dan frontend tidak bisa berbeda tanpa ketahuan.

### Indexer (`ebb-server indexer`)

- Membaca `getEvents` dengan filter contract ID Ebb dan menyimpan cursor terakhir di tabel `indexer_cursor`, jadi setelah restart ia melanjutkan dari posisi terakhir.
- Setiap event di-decode menjadi struct bertipe dari `ebb-types`, lalu ditulis dengan kunci unik `(ledger, tx_hash, event_index)`, sehingga menulis ulang event yang sama tidak menggandakan data.
- Stellar punya finalitas langsung tanpa reorg, jadi data yang sudah ditulis tidak perlu dibatalkan.
- Kalau event sudah lewat masa simpan RPC, indexer mengisi ulang dari storage kontrak (`get_claim`, `get_order`).
- Rekonsiliasi tiap 10 menit: total outstanding dan saldo cadangan di Postgres dibandingkan dengan nilai di kontrak, dan selisih sekecil apa pun memicu alert.

### Keeper (`ebb-server keeper`)

Job dijadwalkan dengan `tokio` dan disimpan di tabel `jobs`. Worker mengambil job dengan `SELECT … FOR UPDATE SKIP LOCKED`, sehingga beberapa instance bisa jalan tanpa mengerjakan job yang sama. Job yang gagal dicoba lagi dengan jeda yang makin panjang, dan setelah batas percobaan ditandai gagal dan muncul di metrik.

| Job | Kapan | Apa yang dilakukan |
| --- | --- | --- |
| `nav-sign-submit` | Tiap jam | Tiga kunci menandatangani laporan NAV (ed25519, format sama dengan kontrak) lalu mengirimnya ke `oracle_guard` |
| `issuer-fulfill` | Tiap 5 menit | `mock_issuer.fulfill` untuk redemption yang jatuh tempo pada jam buka; satu redemption sengaja ditolak untuk skenario default |
| `settle` | Dipicu event, cadangan tiap 5 menit | `exit_vault.settle` untuk klaim yang sudah dibayar issuer |
| `default-watch` | Tiap 5 menit | `mark_default` untuk klaim yang lewat masa tenggang |
| `recover` | Dipicu event | `recover` saat issuer membayar setelah default |
| `order-filler` | Dipicu setoran LP | `fill_exit_order` untuk order yang sekarang bisa terisi |
| `rate-sync` | Tiap jam | Suku bunga USDC dari Blend untuk komponen waktu |
| `ttl-bumper` | Harian | Memperpanjang TTL klaim dan order terbuka |
| `clawback-watch` | Tiap 5 menit | Membandingkan saldo dana vault dengan catatan, memanggil `mark_clawed_back` kalau kurang |
| `cctp-check` | Dipicu event | Mengecek attestation Circle dan mint di Base Sepolia |

Setiap jenis job memakai akun pengirim sendiri, supaya sequence number tidak bentrok saat beberapa job jalan bersamaan. Semua job idempoten karena kontrak menolak aksi ganda.

### Database (Postgres 16)

| Tabel | Isi |
| --- | --- |
| `indexer_cursor` | Posisi ledger terakhir yang sudah diindeks |
| `events` | Semua event mentah dengan versi skema |
| `claims` | Status, porsi per tingkatan, tx hash tiap langkah |
| `exit_orders` | Order, batas diskon, status, klaim hasil pengisian |
| `tier_snapshots` | Likuiditas, utilisasi dan nilai saham per tingkatan, tiap jam |
| `nav_reports` | Laporan per penanda tangan, median, umur |
| `jobs` | Antrean keeper, jumlah percobaan, error terakhir |
| `stats_daily` | Volume exit, diskon rata-rata, imbal LP, klaim lunas dan gagal |

Postgres hanya salinan untuk dibaca. Kalau dihapus, indexer bisa membangunnya lagi dari chain.

### Observability

- Log terstruktur JSON lewat `tracing`.
- Metrik Prometheus: umur NAV terakhir, jarak ledger indexer, job gagal, waktu exit, saldo akun keeper.
- Halaman status di web yang membaca `/health` dan `/metrics`, supaya juri bisa melihat backend hidup.

### Menjalankan dan deploy

- `docker compose up` menyalakan Postgres, `ebb-server all` dan web. Image Rust dibangun multi-stage dengan `cargo-chef` agar build cepat.
- `pnpm demo` tetap bisa jalan langsung ke testnet tanpa Docker.
- Versi live: server di Fly.io atau Railway, Postgres terkelola, web di Vercel.

### Wallet, login dan sesi

- **Wallet asli adalah jalur utama:** passkey lewat Smart Account Kit (akun smart contract dengan Face ID atau sidik jari, biaya transaksi ditanggung OpenZeppelin Relayer) dan Freighter atau wallet lain lewat Stellar Wallets Kit. Mode demo hanya jalan pintas tambahan untuk juri.
- **Login = membuktikan kepemilikan alamat:** akun biasa (alamat G) memakai SEP-10, akun passkey (alamat C) memakai SEP-45 (web auth untuk akun kontrak, masih draft). Server membuat challenge, wallet menandatanganinya, server memverifikasi lalu memberi JWT berumur pendek.
- **Sesi hanya untuk membaca data pribadi:** posisi LP, klaim dan exit order milik pengguna, preferensi notifikasi. Setiap transaksi uang tetap ditandatangani wallet; JWT tidak pernah bisa memindahkan dana.
- **Endpoint:** `GET /auth/challenge?account`, `POST /auth/token`, `GET /api/me/positions`, `/api/me/claims`, `/api/me/orders`.
- **Tabel tambahan:** `users` (alamat, jenis akun, preferensi) dan `sessions` (JWT yang aktif, bisa dicabut).

### Kunci dan rahasia

- Semua kunci (demo, penanda tangan NAV, issuer tiruan, akun keeper) hanya di variabel lingkungan hosting dan GitHub Secrets, tidak pernah di repo. `.env.example` hanya berisi nama variabel.
- Akun demo dan keeper hanya memegang dana testnet, dengan batas per transaksi.

### Tes backend

- Unit untuk `ebb-math` dan decode event, plus tes properti bahwa hasil `ebb-math` sama dengan hasil kontrak untuk input acak.
- `#[sqlx::test]` dengan database sementara untuk indexer dan antrean job.
- End to end di jaringan lokal (`stellar container start`) di CI: deploy kontrak, jalankan server, lalu pastikan indexer dan keeper menyelesaikan siklus klaim sampai settle dan default.

## TypeScript SDK (`@ebb/sdk`)

SDK TypeScript dipakai web, skrip demo dan wallet pengguna (passkey atau Freighter), karena penandatanganan oleh pengguna terjadi di browser. Server memakai crate Rust \`ebb-chain\` dan \`ebb-math\` yang sama dengan kontrak. SDK juga menjadi produk untuk integrator di jalur mainnet (wallet dan aplikasi treasury yang ingin menawarkan exit instan).

```ts
const ebb = createClient({ network: 'testnet', signer });   // signer: demo | passkey | freighter

ebb.quoteExit({ fund, shares }): Promise<Quote>
ebb.exit({ fund, shares, minUsdcOut, quote }): Promise<{ claimId, txHash }>
ebb.exitToChain({ fund, shares, minUsdcOut, quote, chain: 'base-sepolia', recipient }): Promise<{ claimId, burnTx, mintTx? }>
ebb.depositLp({ tier, usdc }): Promise<{ shares, txHash }>
ebb.withdrawLp({ tier, shares }): Promise<{ usdc, txHash }>
ebb.getTiers(): Promise<Tier[]>
ebb.getClaim(id): Promise<ClaimWithHistory>
ebb.listClaims({ fund?, status? }): Promise<ClaimWithHistory[]>
ebb.getNav(fund): Promise<NavReading>
ebb.nextIssuerOpen(fund): Promise<Date>
ebb.getStats(): Promise<Stats>
ebb.getDeployment(): Deployment
ebb.triggerGuard(caseName): Promise<{ txHash, errorCode }>   // hanya testnet
```

Fungsi SDK tambahan: `ebb.routeExit({ fund, shares })` membandingkan Ebb, pasar on-chain dan menunggu issuer lalu merekomendasikan yang terbaik; `ebb.placeExitOrder`, `ebb.cancelExitOrder`, `ebb.getOrder`; dan `ebb.withSep8(approvalUrl)` untuk dana yang butuh persetujuan issuer per transaksi.

- Error kontrak dipetakan ke kelas error bertipe (`NavStaleError`, `SlippageError`, dan seterusnya) dengan pesan yang bisa langsung ditampilkan UI.
- Semua angka uang dikembalikan sebagai `bigint` stroop plus helper format.
- Signer adalah antarmuka kecil (`signTransaction`, `address`), jadi mode demo, passkey (Smart Account Kit) dan Freighter (Stellar Wallets Kit) bisa ditukar tanpa mengubah kode lain.
- Tes SDK berjalan terhadap testnet di CI dengan akun khusus tes.

## Keamanan dan pengujian

Setiap penjaga punya tes yang membuktikan ia menolak, dan sebagian juga dijalankan di testnet sehingga ada tx gagal yang bisa dicek juri.

### Model ancaman

| Ancaman | Penjaga | Kode error |
| --- | --- | --- |
| Satu penanda tangan NAV nakal atau rusak | Median 3 sumber, minimal 2 segar | 202 |
| Semua NAV basi (feed mati di akhir pekan) | Umur maks 24 jam, exit berhenti | 200 |
| Manipulasi NAV mendadak | Batas langkah 2% per update | 201 |
| Token tiruan dengan kode sama | Issuer pinning di `fund_registry` | 101 |
| Issuer telat atau gagal membayar | Masa tenggang, `mark_default`, pemutus otomatis per dana | 102 |
| Eksposur menumpuk di satu dana | `max_per_tx` dan `max_outstanding` | 302 |
| Kuotasi basi dipakai belakangan | `quote_expiry` 60 detik | 300 |
| Harga berubah antara kuotasi dan eksekusi | `min_usdc_out` | 301 |
| LP kabur membawa USDC yang sedang dipakai | Penarikan dibatasi USDC tersedia | 500 |
| Pemanggil tanpa hak mengubah konfigurasi | Peran admin dan issuer lewat OpenZeppelin access control | 900 |
| `settle` atau default ganda | Status klaim satu arah | 401 |
| Kunci demo bocor | Kunci hanya di env, akun demo hanya testnet, batas per transaksi | – |

### Lapisan tes

| Lapisan | Alat | Isi |
| --- | --- | --- |
| Unit kontrak | `cargo test` dengan `soroban-sdk` testutils | Setiap fungsi, setiap kode error, matematika diskon sampai stroop |
| Integrasi kontrak | Lingkungan tes dengan semua kontrak + Stellar Asset Contract asli | Alur penuh: setor LP → exit beberapa tingkatan → fulfill → settle; dan alur gagal → default |
| Properti dan fuzz | `cargo fuzz` / proptest sesuai panduan fuzzing Stellar | Invarian 1, 2, 3 tetap benar setelah urutan aksi acak |
| SDK | Vitest terhadap testnet | Kuotasi cocok dengan simulasi, error terpetakan |
| End to end | Skrip `demo.ts` di CI terhadap testnet | Menghasilkan tx hash yang dicetak ke log CI |

### Daftar tes adversarial wajib

- [ ] NAV basi → exit ditolak (200)
- [ ] Lompatan NAV lebih dari 2% → `submit_nav` ditolak (201)
- [ ] Satu sumber menyimpang → median tetap benar; dua menyimpang → ditolak (202)
- [ ] Laporan dari penanda tangan tidak terdaftar → ditolak (203)
- [ ] Token dengan kode sama dari issuer lain → ditolak (101)
- [ ] Exit melebihi `max_per_tx` atau `max_outstanding` → ditolak (302)
- [ ] Likuiditas LP tidak cukup → ditolak, tidak terisi sebagian diam-diam (303)
- [ ] Kuotasi kedaluwarsa → ditolak (300)
- [ ] `min_usdc_out` tidak tercapai → ditolak (301)
- [ ] LP menarik USDC yang sedang mendanai klaim → ditolak (500)
- [ ] `settle` sebelum issuer membayar → ditolak (402); `settle` dua kali → ditolak (401)
- [ ] `mark_default` sebelum masa tenggang → ditolak (400)
- [ ] Klaim gagal → hanya tingkatan pendana yang rugi, dan exit baru untuk dana itu berhenti (102)
- [ ] Pemanggil tanpa hak memanggil fungsi admin → ditolak (900)
- [ ] Exit diisi 3 tingkatan → pembagian pokok dan diskon saat settle tepat sampai stroop

* [ ] Penjual yang tidak diotorisasi issuer → ditolak (103)
* [ ] LP di luar daftar → ditolak (104)
* [ ] Laporan NAV dengan tanda tangan salah atau `seq` tidak naik → ditolak (204, 205)
* [ ] Issuer melakukan clawback dari vault → `mark_clawed_back` menjeda dana, cadangan menanggung dulu (105)
* [ ] Issuer membayar setelah default → `recover` mengembalikan dana ke cadangan dan tingkatan dengan urutan terbalik
* [ ] Exit order terisi otomatis setelah setoran LP baru; order kedaluwarsa tidak bisa diisi (304); order yang butuh diskon di atas batas penjual tidak terisi (305)
* [ ] `execute_upgrade` sebelum timelock selesai → ditolak (600)
* [ ] Setoran pertama ke tingkatan kosong tidak bisa dipakai untuk serangan inflasi saham

## Metrik

| Metrik | Target versi hackathon | Diukur dari |
| --- | --- | --- |
| Exit berhasil di testnet | Minimal 10, termasuk dari beberapa tingkatan | Event `exit` |
| Siklus klaim lengkap | Minimal 3 lunas dan 1 gagal | Event `settled` dan `defaulted` |
| Penolakan yang bisa dicek | 5 tx gagal dengan kode error berbeda | Guard lab |
| Waktu dari klik sampai USDC diterima | Di bawah 10 detik | Log API |
| Tes yang lulus di CI | Semua tes adversarial + invarian | GitHub Actions |
| Keeper hidup | NAV tidak pernah basi lebih dari 2 jam selama periode penjurian | Event `submit_nav` |

Metrik produk untuk jalur mainnet: USDC yang di-exit per minggu, persentase exit di luar jam kerja issuer, diskon rata-rata, imbal tahunan LP, dan tingkat klaim gagal.

## Risiko yang tersisa

Tidak ada desain yang menghilangkan semua risiko. Ini yang tetap ada, dan bagaimana PRD menjawabnya:

| Risiko | Kenapa tetap ada | Jawaban |
| --- | --- | --- |
| Issuer tidak mau meng-allowlist vault | Keputusan bisnis issuer | Posisikan Ebb sebagai jalur likuiditas resmi issuer; mulai dari satu dana dan satu issuer |
| Regulasi pembelian saham dana | Berbeda per yurisdiksi | Dijalankan entitas berlisensi atau issuer sendiri; README menyebutnya pertanyaan terbuka |
| LP tidak cukup di akhir pekan | Pasar dua sisi butuh waktu | Kurva utilisasi menaikkan imbal saat kosong; exit order menampung permintaan yang belum terisi |
| NAV dana turun tajam antara exit dan settle | Risiko pasar | Dana pasar uang bergerak kecil; batas eksposur per dana; premi risiko tingkatan |
| Bug kontrak | Belum diaudit | Tes adversarial, fuzzing invarian, audit sebelum mainnet, batas eksposur awal kecil |

## README dan Path to mainnet

### Isi README (urutan)

1. **Ebb:** satu kalimat (“Exit tokenized fund shares to USDC in seconds, any day of the week”), angka hero, screenshot, link live.
2. **Who it’s for:** pemegang dana tertokenisasi yang butuh USDC di luar jam kerja issuer, dan LP yang mencari imbal jangka pendek.
3. **How to run:** docker compose up atau `pnpm i && pnpm demo`; daftar variabel lingkungan tanpa nilai rahasia; versi Stellar CLI, Rust dan Node.
4. **On-chain proof:** tabel contract ID dari `deployments/testnet.json`, tx hash exit, settle, default dan 5 penolakan.
5. **Architecture:** diagram komponen, alur dana, rumus harga.
6. **Contracts:** antarmuka, kode error, invarian.
7. **SDK and API:** contoh pemakaian `@ebb/sdk` dan daftar endpoint.
8. **Real vs simulated:** USDC testnet Circle dan CCTP asli; aset LXF, issuer dan reporter NAV tiruan.
9. **Tests:** cara menjalankan, jumlah tes, link CI.
10. **Path to mainnet** (di bawah).
11. **Limitations:** belum diaudit, testnet saja, bukan penawaran.

`AGENTS.md` berisi ringkasan yang sama dalam bentuk perintah langkah demi langkah, karena halaman hackathon menerima README atau AGENTS.md untuk instruksi menjalankan.

### Path to mainnet

- **Izin issuer dan KYC:** token dana RWA biasanya hanya boleh dipegang akun yang sudah KYC. Vault Ebb harus di-allowlist issuer sebagai pemegang yang memenuhi syarat, dan penjual juga harus pemegang sah. Karena kontrak bisa membuat trustline sendiri sejak Protocol 26, vault bisa memegang aset allowlist seperti akun biasa. Model kerja samanya: issuer menjadikan Ebb jalur exit instan resmi untuk dananya.
- **NAV:** reporter tiruan diganti feed NAV resmi issuer, dicek silang dengan oracle yang ada di Stellar (Reflector, RedStone, Pyth, Chainlink), dengan aturan median dan basi yang sama.
- **Siapa LP-nya:** market maker, dana kredit kripto, treasury yang ingin imbal jangka pendek, atau penyedia likuiditas milik issuer sendiri. Risiko yang mereka tanggung: redemption terlambat atau gagal, perubahan NAV antara exit dan settle (kecil untuk dana pasar uang), dan risiko kontrak. Tingkatan diskon membuat risiko itu terlihat dan terbatas.
- **Regulasi:** membeli saham dana atau klaim redemption bisa termasuk aktivitas efek yang diatur, jadi Ebb di mainnet kemungkinan harus dijalankan entitas berlisensi atau oleh issuer sendiri, dengan KYC untuk penjual dan LP. README menyebut ini sebagai pertanyaan terbuka.
- **Keamanan:** audit kontrak sebelum dana asli masuk, batas eksposur awal yang kecil, dan peluncuran bertahap per dana.
- **Infrastruktur:** backend sudah memakai Postgres dan worker; di mainnet tinggal replika database, kunci keeper dan penanda tangan di HSM atau KMS, dan alert dari metrik yang sudah ada.

### Hal terbuka

- Nama “Ebb” belum dicek: apakah sudah dipakai proyek lain di Stellar atau kripto, dan apakah domainnya masih tersedia.
- Angka hero di landing (diskon dan hitung mundur) adalah contoh sampai kontrak berjalan.

## Naskah demo (sekitar 2 menit)

1. **0:00–0:15:** “Sabtu malam, treasury butuh USDC, tapi dana pasar uangnya baru bisa ditebus Senin.” Landing dengan hitung mundur ke jam buka issuer.
2. **0:15–0:40:** Terminal: `pnpm demo` menyetor LP ke 3 tingkatan lalu menjalankan exit 100.000 saham; tampilkan kuotasi, USDC diterima, dan tx hash di stellar.expert.
3. **0:40–1:00:** Exit yang sama dengan tujuan Base Sepolia; tx burn di Stellar dan mint di Base.
4. **1:00–1:20:** Keeper menjalankan `fulfill` dan `settle`; nilai saham tingkatan LP naik sebesar diskon. Lalu satu redemption ditolak issuer, `mark_default` membekukan dana itu dan hanya tingkatan pendana yang rugi.
5. **1:20–1:45:** Guard lab: NAV basi, lompatan NAV, token tiruan, melebihi kapasitas, harga lewat batas; lima tx gagal dengan kode error.
6. **1:45–2:00:** CI hijau dengan jumlah tes, tabel real vs simulated, Path to mainnet, link repo.
