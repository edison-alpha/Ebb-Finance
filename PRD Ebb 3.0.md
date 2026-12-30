# PRD Ebb 3.0

30 Des 2026 · draf untuk disetujui tim

Dokumen ini menggantikan konsep, ekonomi, kontrak, dan daftar fitur di `PRD Liquid Exit 2.0.md`. Target submit tetap Jumat 1 Jan 2027 pukul 20.00 WIB.

## Konsep dalam satu kalimat

**Ebb mempertemukan orang yang ingin keluar dari dana tokenisasi dengan orang yang ingin masuk, dalam satu transaksi, saat issuer tutup.**

Tagline (Inggris, untuk UI): **Every exit is someone's entry.**

Ebb bekerja dalam dua lapis:

1. **Crossing.** Orang yang menunggu keluar dan orang yang menunggu masuk bertemu di NAV penuh, tanpa diskon.
2. **Tide bid.** Sisa yang belum bertemu dibeli market maker dengan diskon yang mengecil menjelang issuer buka.

USDC pembeli dan saham penjual tetap di wallet masing-masing sampai bertemu. Keduanya berpindah dalam satu transaksi. Kalau satu sisi gagal, semuanya batal.

## Kenapa ini celah yang nyata

Dua temuan ini harus menjadi pembuka README dan video.

**1. Dana sendiri menyatakan tidak mengerjakannya.** Prospektus BENJI dari Franklin Templeton (1 Agustus 2026, bagian "Peer-to-Peer Transfer of Shares") memperbolehkan pemegang terdaftar saling memindahkan saham kapan saja, termasuk di luar jam kerja, dan penerima langsung mulai menerima imbal. Lalu:

> "neither the Fund nor its transfer agent will play any role in connecting transferors and transferees."

Pembelian dan penjualan lewat issuer hanya diproses di jam kerja ([prospektus](https://www.franklintempleton.com/forms-literature/download-preview/9001-P)). Ebb adalah peran yang kosong itu.

**2. Kedua sisi memang menunggu bersamaan.** Kami membaca sekitar 120 hari order BENJI di Stellar mainnet ([cara dan batasannya](evidence/README.md)):

- 98 penjual dan 162 pembeli harus menunggu, umumnya sekitar 14 jam.
- **76 dari 98 penjual menunggu bersamaan dengan minimal satu pembeli.**
- Untuk penjualan sampai $10.000, **38 dari 70 bisa terisi penuh di NAV**, tanpa market maker.
- Dari semua nilai, hanya 1% yang bisa bertemu, karena satu penjualan $25 juta mendominasi. Penjual besar tetap butuh lapis kedua. Sebutkan ini juga, jangan disembunyikan.

## Apa yang berubah dari 2.0

| | 2.0: pool | 3.0: standing bid |
| --- | --- | --- |
| Uang LP | Disetor dan terkunci di vault | Tetap di wallet, ditarik hanya saat ada exit |
| Saham yang dijual | Ditahan vault, menunggu issuer | Langsung jadi milik pembeli |
| Diskon | Angka tetap 5, 12, 25 bps | Ditentukan pembeli yang bersaing |
| Siapa yang bisa membeli | LP saja | Siapa pun yang diizinkan issuer, termasuk investor biasa |
| Gagal bayar issuer | Kerugian dibagi ke tingkatan dan cadangan | Tidak ada kerugian bersama; pembeli memegang saham dana, seperti pemegang lain |
| Yang ditahan Ebb | USDC LP dan saham dana | Tidak ada di antara transaksi |

Empat masalah 2.0 yang ikut selesai:

1. **Uang LP menganggur.** Memasang bid tidak mengunci uang. Satu saldo USDC bisa mendukung bid di beberapa dana.
2. **Imbal tidak sebanding dengan risiko.** Pembeli 2.0 menanggung gagal bayar demi 5 bps. Di 3.0 ia memegang dana yang memang ia pilih, dan menerima imbal dana itu sejak detik pertama.
3. **Janji di landing tidak cocok dengan kontrak.** Landing sudah menulis "Ebb holds nothing between fills". Dengan 2.0 itu salah, dengan 3.0 itu benar.
4. **Exit berhenti di akhir pekan.** 2.0 menolak NAV yang lebih tua dari 24 jam. Kalau NAV terakhir terbit Jumat sore, exit mati di Sabtu malam, tepat saat dibutuhkan. Perbaikannya ada di bagian Pelindung.

## Posisi terhadap semua pesaing

Dibaca dari README mereka pada 30 Des 2026, tidak diuji.

| Proyek | Siapa yang membeli | Harga untuk penjual | Kelemahan |
| --- | --- | --- | --- |
| ClearExit | Pool LP | NAV − 12,5 sampai 100 bps | Kas menganggur; volume saat ini belum menutup biaya LP (diakui sendiri) |
| Curb | Pool LP | NAV − 4 sampai 34 bps | "Free USDC earns nothing" (diakui sendiri) |
| Spillway | Vault LP | Biaya 5 bps, untuk bayar invoice | LP menanggung risiko dana (diakui sendiri) |
| Sluice | Pembeli lelang | NAV − 0,5% sampai 8% | Penjual menunggu harga lelang turun |
| Standby | Pembeli terdaftar, uang dikunci | Misalnya NAV − 1,5%, untuk likuidasi | Penyedia bisa kalah dari T-bill di tahun yang sepi (diakui sendiri) |
| Outro | Pembeli terdaftar, uang dikunci | Harga order, untuk likuidasi | Uang terikat sampai tenggat |
| Oriel | Tidak menjual, meminjam | 25 bps + bunga | Saham bisa dijual paksa di atas 90% (diakui sendiri) |
| **Ebb** | **Investor yang memang mau masuk**, lalu market maker | **NAV penuh**, dikurangi 1 bps, di lapis 1 | Penjual besar bergantung pada lapis 2 |

**Celahnya:** proyek exit di atas mencari orang yang mau menyiapkan uang untuk menampung penjual, dan itu mahal. Ebb lebih dulu memakai uang yang memang sedang menuju dana itu.

**Kalimat untuk juri:** "Others pay someone to wait. We match people who are already waiting."

**Di mana mereka lebih unggul:** ClearExit dan Curb sudah teruji jauh lebih dalam, dan pool bisa membayar seketika walau tidak ada pembeli yang datang. Jangan mengklaim Ebb lebih cepat atau lebih lengkap.

**Yang tidak boleh diklaim sebagai baru:** exit instan, tanpa pool, pembeli terdaftar, harga dari NAV, dan pelindung harga. Semuanya sudah ada di proyek lain. Jangan menyebut nama pesaing di video.

## Tiga ide pembeda

### 1. Crossing di NAV

Saat issuer tutup, investor yang ingin masuk juga baru dilayani di hari kerja berikutnya. Ebb mempertemukan kedua antrean:

- **Penjual** mendapat USDC di NAV penuh, dikurangi biaya Ebb 1 bps.
- **Investor baru** mendapat saham sekarang dan langsung mulai menerima imbal.
- **Issuer** tidak kehilangan dana kelolaan, karena saham berpindah tangan dan tidak ditebus.

Penjual memilih: **exit sekarang** ke bid yang ada, atau **antre di NAV** sampai pembeli datang. Antrean penting: di data BENJI, 13 dari 40 penjual yang bisa terisi penuh baru lengkap setelah pembeli datang belakangan. Kalau tidak bertemu sampai issuer buka, penjual memakai jalur issuer seperti biasa. Mengantre di Ebb tidak mengunci sahamnya.

### 2. Diskon yang surut

Setiap bid terdiri dari dua angka: potongan tetap dan bunga per tahun. Kontrak menghitung diskonnya dari sisa waktu sampai issuer membayar:

```text
diskon bid = potongan tetap + bunga per tahun × waktu tunggu / 365 hari
```

Diskon paling besar di Jumat malam dan mengecil sendiri menjelang issuer buka, tanpa pembeli mengubah apa pun. Kontrak mengambil bid termurah lebih dulu.

**Contoh (ilustrasi, bukan angka pasar).** Menjual 1.000.000 saham di NAV 1,0000. Issuer buka Senin 09.00 WIB dan membayar sehari kemudian.

| Pembeli | Bid | Terisi | Diskon Sabtu 02.00 | Diskon Senin 08.00 |
| --- | --- | --- | --- | --- |
| Investor baru | 0 bps + 0% | 300.000 | 0 bps | 0 bps |
| Market maker A | 1 bps + 3% | 400.000 | 3,71 bps | 1,86 bps |
| Market maker B | 3 bps + 5% | 300.000 | 7,51 bps | 4,43 bps |
| Biaya Ebb | | | 1 bps | 1 bps |
| **Total penjual** | | **1.000.000** | **4,73 bps** | **3,07 bps** |
| **USDC diterima** | | | **999.526,51** | **999.692,95** |

### 3. Return ticket

Setelah exit, satu tombol masuk antrean beli kembali di NAV, memakai USDC hasil exit yang tidak jadi dipakai. Penjual hari Sabtu menjadi pembeli hari Minggu. Secara teknis ini hanya `place_bid` dengan diskon 0, jadi hampir tanpa kontrak tambahan. Fitur ini membuat Ebb menjawab "saya hanya butuh uang sebentar" tanpa utang.

Return ticket tidak menjamin posisi kembali. Ia terisi hanya kalau ada penjual lain; kalau tidak, pengguna membeli lewat issuer saat buka.

## Bukti pasar

- **Polanya sudah dipilih pemain besar.** Pada Februari 2026, Uniswap Labs dan Securitize mengumumkan perdagangan dana BUIDL dari BlackRock lewat pembeli terdaftar, 24 jam, dengan settlement atomik ([Business Wire](https://www.businesswire.com/news/home/20260211927423/en)). Di sana yang memberi kuotasi adalah market maker. Di Ebb, setiap pemegang yang diizinkan issuer bisa memasang bid.
- **Skala di Stellar:** RWA di Stellar lebih dari $5 miliar per November 2026 ([laporan Q3 SDF](https://stellar.org/blog/foundation-news/q3-2026-the-rail-put-to-work), dikutip dari PRD 2.0).
- **Cocok dengan prompt hackathon:** "a clean way to exit one".

## Pengguna

| Peran | Siapa | Yang didapat |
| --- | --- | --- |
| Penjual utama | Usaha kecil atau individu terdaftar, penjualan sampai sekitar $100.000 | NAV penuh lewat crossing |
| Penjual besar | Treasury, fintech, DAO | USDC sekarang lewat tide bid, dengan diskon yang pasti |
| Pembeli harian | Investor terdaftar yang ingin masuk dana | Saham sekarang di NAV, tidak menunggu Senin |
| Pembeli profesional | Market maker, atau issuer sendiri | Diskon + imbal dana, tanpa mengunci modal |

**Siapa pembeli pertama:** issuer. Dengan satu bid dari kasnya sendiri, issuer memberi pemegangnya jalan keluar 24 jam dan menentukan sendiri biayanya.

## Fitur

**Wajib untuk submit**

1. **Exit:** kuotasi 60 detik yang memisahkan bagian crossing (0 bps) dan bagian tide bid, satu tanda tangan, tanda terima dengan tx hash.
2. **Antre di NAV:** untuk kedua sisi, pasang dan cabut. Layar menampilkan "Aset Anda masih di wallet Anda". Tide bid memakai form yang sama, ditambah diskon.
3. **Jual atau tunggu:** perbandingan jujur antara exit sekarang dan menunggu issuer di NAV penuh, termasuk saran menunggu kalau penjual tidak buru-buru.
4. **Return ticket:** satu tombol di tanda terima.
5. **Redeem oleh pembeli:** pembeli menebus saham ke issuer tiruan dan melihat selisihnya, supaya siklusnya lengkap.
6. **Proof:** contract ID, tx sukses, tx ditolak, tabel asli vs tiruan, dan saldo Ebb yang sama sebelum dan sesudah setiap exit.

**Setelah submit:** kirim USDC ke Base lewat CCTP, passkey, SEP-8, vault untuk LP pasif, indexer Rust dengan Postgres.

**Dihapus:** tiga tingkatan LP, dana cadangan, urutan penanggung kerugian, `mark_default`, `recover`, kurva utilisasi, dan saham LP. Semuanya hanya diperlukan karena 2.0 memakai pool.

## Layar

| Rute | Isi | Perubahan dari app sekarang |
| --- | --- | --- |
| `/` | Hero, jam issuer, diskon saat ini yang mengecil | Ganti bagian LP: tidak ada tingkatan dan setoran |
| `/exit` | Kuotasi, daftar bid yang dipakai, "jual atau tunggu", tanda terima, return ticket | Rincian diskon per bid, bukan per komponen |
| `/earn` | Antre masuk di NAV, pasang tide bid, bid aktif, saham yang sudah dibeli, redeem | Ganti setor/tarik per tingkatan |
| `/claims` | Riwayat exit dan pembelian | Status `defaulted` dan `settled` hilang |
| `/proof` | Bukti on-chain dan guard lab | Isi dengan tx asli |

## Kontrak

Tiga kontrak: `ebb_book`, `nav_guard`, dan `mock_issuer` (tiruan).

```rust
// ebb_book
fn place_bid(env, buyer: Address, fund: Address, max_usdc: i128,
             base_bps: u32, rate_bps: u32, expires_at: u64) -> u64;
fn cancel_bid(env, buyer: Address, bid_id: u64);
fn place_ask(env, seller: Address, fund: Address, shares: i128, expires_at: u64) -> u64;  // antre di NAV
fn cancel_ask(env, seller: Address, ask_id: u64);
fn cross(env, ask_id: u64, bid_id: u64) -> i128;   // siapa saja; hanya kalau diskon bid 0
fn prune_bid(env, bid_id: u64);          // siapa saja; hanya bid kedaluwarsa atau tanpa dana
fn quote(env, fund: Address, shares: i128) -> Quote;                 // read-only
fn exit(env, seller: Address, fund: Address, shares: i128,
        min_usdc_out: i128, expires_at: u64, to: MuxedAddress) -> u64;

// nav_guard
fn submit_nav(env, fund: Address, report: NavReport, sigs: Vec<NavSig>);
fn nav(env, fund: Address) -> NavReading;          // gagal kalau harga tidak aman
fn payout_wait(env, fund: Address) -> u64;         // detik sampai issuer membayar
```

### Alur `exit`, satu transaksi

1. Penjual menandatangani jumlah saham dan USDC minimum.
2. Kontrak membaca NAV dan waktu tunggu dari `nav_guard`.
3. Saham pindah dari penjual ke kontrak.
4. Untuk setiap bid dari yang termurah: USDC ditarik dari wallet pembeli, saham dikirim ke pembeli.
5. USDC dikirim ke penjual, biaya 1 bps ke Ebb.
6. Kontrak memastikan saldonya kembali seperti sebelum transaksi. Kalau tidak, semuanya batal.

### Keputusan teknis

- **USDC tetap di wallet pembeli** memakai `approve` pada token USDC, dengan batas jumlah dan tanggal kedaluwarsa. Kontrak hanya bisa menarik sebesar itu.
- **Saham lewat kontrak sesaat** (langkah 3 dan 4). Kalau penjual menandatangani transfer ke pembeli tertentu, perubahan urutan bid akan membatalkan tanda tangannya. Dengan cara ini tanda tangan tetap berlaku. Syaratnya: issuer mengizinkan alamat kontrak Ebb, karena alamat kontrak harus diotorisasi untuk memegang aset *auth required* ([dokumentasi Stellar](https://developers.stellar.org/docs/tokens/stellar-asset-contract)).
- **Antrean penjual** memakai cara yang sama: `approve` pada saham, lalu `cross` memindahkan kedua aset sekaligus. Siapa saja boleh memanggil `cross`, karena harganya selalu NAV.
- **Bid kosong dilewati.** Pembeli bisa memindahkan USDC kapan saja, jadi kuotasi memakai angka terkecil dari sisa bid, izin, dan saldo.
- **Maksimal 16 bid per dana dan 4 bid per exit**, supaya biaya transaksi terbatas. Bid yang lebih baik menggeser yang terburuk. Batas ini perlu diuji di testnet.
- **Izin mengikuti issuer.** Penjual dan pembeli dicek dengan `authorized()` di kontrak aset dana. Ebb tidak membuat daftar KYC sendiri.

### Kode error

| Kode | Arti |
| --- | --- |
| 100 `NotRegistered` | Dana tidak terdaftar, atau tokennya bukan token resmi issuer |
| 103 `NotEligible` | Penjual atau pembeli tidak diizinkan issuer |
| 200 `NavStale` | NAV lewat dari jadwal terbit berikutnya |
| 201 `NavStep` | NAV melompat lebih dari 2% |
| 202 `NavDisagree` | Dua sumber berbeda lebih dari 1% dari median |
| 204 `BadSignature` | Tanda tangan NAV salah |
| 300 `QuoteExpired` | Kuotasi lewat 60 detik |
| 301 `Slippage` | USDC di bawah batas yang disetujui penjual |
| 303 `NoLiquidity` | Bid yang punya dana tidak cukup |
| 500 `BalanceChanged` | Saldo Ebb tidak kembali seperti semula |

## Pelindung

Bid yang dibiarkan terbuka berbahaya kalau harganya basi: penjual yang tahu NAV baru lebih rendah bisa menjual ke bid lama. Karena itu `nav_guard` bagian dari produk, dan menjadi alasan orang berani meninggalkan bid semalaman.

- **NAV mengikuti kalender issuer.** NAV Jumat berlaku sampai jadwal terbit berikutnya ditambah tenggang 2 jam, dengan batas mutlak 96 jam. NAV yang terlambat di hari kerja tetap ditolak. Libur panjang di atas 96 jam menghentikan exit.
- **Median 3 penanda tangan**, minimal 2, dengan nomor urut yang harus naik.
- **Batas lompatan 2%** per laporan.
- **Bid selalu punya batas** jumlah dan tanggal.

## Yang diuji

1. Saldo Ebb sama sebelum dan sesudah setiap exit, termasuk saat ada yang mengirim token langsung ke kontrak.
2. Penjual tidak pernah menerima di bawah `min_usdc_out`.
3. Pembeli tidak pernah membayar di atas harga bidnya atau melebihi `max_usdc`.
4. Kalau satu transfer gagal, tidak ada saldo yang berubah.
5. Bid termurah selalu dipakai lebih dulu.
6. Bid tanpa dana dilewati dan tidak menggagalkan exit.
7. `cross` selalu memakai NAV, dan menolak bid yang punya diskon.
8. Setiap kode error punya satu tes yang memicunya.

## Pertanyaan juri

**Apa bedanya dengan proyek exit lain di hackathon ini?**
> Mereka membayar seseorang untuk menunggu penjual. Kami lebih dulu mempertemukan orang yang memang sudah menunggu. Di BENJI, 76 dari 98 penjual yang menunggu punya pembeli di saat yang sama.

**Bukannya hanya 1% dari nilainya?**
> Betul, karena satu penjualan $25 juta. Crossing melayani banyak penjualan kecil di NAV. Penjualan besar masuk ke market maker.

**Kenapa tidak pakai DEX bawaan Stellar?**
> Offer di sana memakai harga tetap, sedangkan NAV berubah. Bid Ebb mengikuti NAV, mengecil menjelang issuer buka, dan berhenti sendiri saat NAV basi. Satu saldo USDC juga bisa mendukung bid di beberapa dana.

**Kalau tidak ada pembeli?**
> Exit ditolak sebelum ada yang ditandatangani, dan layar menunjukkan kapan issuer buka. Pembeli tidak mengunci modal, jadi memasang bid hampir tanpa biaya. Pembeli pertama yang kami tuju adalah issuer.

**Kalau issuer sudah menyediakan redemption 24 jam?**
> Untuk dana itu Ebb kurang dibutuhkan, dan layar "jual atau tunggu" akan mengatakannya. Nilai Ebb ada di dana yang masih mengikuti jam kerja.

**Bagaimana Ebb menghasilkan uang?**
> 1 bps dari setiap exit yang terisi, atau $100 per $1 juta.

**Apa risikonya untuk pembeli?**
> Ia memegang saham dana, jadi risiko dananya miliknya. Kontrak hanya bisa menarik USDC sebatas izin yang ia beri. Kontraknya belum diaudit.

## Risiko yang tersisa

- **Pasar tetap butuh dua sisi.** Modal yang tidak terkunci menurunkan hambatan, tetapi tidak menjamin ada pembeli.
- **Bid bisa hilang** saat pembeli memindahkan USDC-nya. Kedalaman yang tampil adalah kondisi saat itu, bukan janji.
- **Issuer harus mengizinkan kontrak Ebb** dan perpindahan antar pemegang.
- **Regulasi adalah risiko terbesar.** Prospektus BENJI menulis bahwa transfer antar pemegang bukan pasar publik, dan harga selain NAV bisa punya akibat hukum. Crossing di NAV mengurangi masalah harga, tetapi mempertemukan pembeli dan penjual tetap bisa memerlukan izin. Tulis ini terbuka di README.
- **BENJI memakai transfer agent** dan wallet terdaftar, jadi kontrak Ebb perlu persetujuan mereka. Demo memakai dana tiruan, bukan BENJI.
- **Data kami dari satu dana.** Pembeli di sana bisa jadi membayar dari bank, bukan dengan USDC.
- **Belum diaudit**, dan hanya berjalan di testnet.

## Urutan kerja sampai submit

1. `ebb_book`, `nav_guard`, `mock_issuer`, beserta tes di atas.
2. Deploy ke testnet. Jalankan satu cerita penuh: 1 antrean masuk di NAV + 2 tide bid → exit → crossing dari antrean → redeem → return ticket, ditambah 5 penolakan.
3. Sambungkan `/exit`, `/earn`, dan `/proof` ke kontrak. Hapus hash tiruan `sim-`.
4. README dengan tabel asli vs tiruan, lalu video.

Kalau waktu habis, potong dari bawah: return ticket dulu, lalu redeem pembeli. Exit, bid, dan proof tidak boleh dipotong.

## Naskah demo (sekitar 90 detik)

1. **Masalahnya, dari data asli.** "In four months, 98 BENJI sellers had to wait. 76 of them were waiting at the same time as a buyer. Nobody introduced them." Tampilkan kalimat di prospektus.
2. **Dua antrean.** Seorang penjual dan seorang investor baru sama-sama menunggu hari Senin. Aset keduanya masih di wallet masing-masing.
3. **Crossing.** Satu transaksi di NAV. USDC masuk, saham pindah, saldo Ebb tetap.
4. **Penjualan besar.** Sisanya diisi tide bid. Majukan waktu ke Senin 08.00 (di simulasi, dan katakan begitu): diskonnya turun dari 4,73 ke 3,07 bps.
5. **Coba curangi.** NAV basi, token palsu, pembeli tanpa izin. Semuanya ditolak dengan kode error.
6. **Return ticket.** Penjual tadi menjadi pembeli berikutnya. *Every exit is someone's entry.*
