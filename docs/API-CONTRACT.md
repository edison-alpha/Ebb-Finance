# Peta API Ebb: dari layar ke kontrak

Acuan untuk FE, kontrak, SDK, dan API. Kalau kode dan dokumen ini berbeda, salah satunya salah dan harus diperbaiki.

## 1. Gambaran besar

```text
apps/web  ->  packages/sdk (@ebb/sdk)  ->  Stellar RPC  ->  ebb_book, nav_guard, mock_issuer, mock_funds, payout_desk
                       |
                       +->  apps/api (@ebb/api): riwayat, harga harian, lawan transaksi demo
```

- **FE tidak pernah memanggil RPC langsung.** Semua lewat `@ebb/sdk`.
- **Uang tidak pernah lewat API.** Semua perpindahan aset ditandatangani pengguna dan dijalankan kontrak.
- **API boleh mati.** Jual, beli, batal, dan cairkan tetap jalan. Yang hilang: riwayat di atas 7 hari, tombol "Simulate a buyer", dan harga harian baru.

## 2. Satuan

| Hal | Kontrak | FE | Konversi |
| --- | --- | --- | --- |
| BENJI, USDC | `i128`, 7 desimal | `number` | `toUnits`, `fromUnits` |
| Harga dana (NAV) | `i128`, 7 desimal | `number` | sama |
| Potongan tetap, bunga per tahun | `u32` bps | bps | tidak ada |
| Diskon hasil hitung | `i128`, 1 = 10^-10 | bps, boleh pecahan | `/ 1_000_000` |
| Waktu | `u64` detik | ms | `* 1000` |
| Waktu tunggu | `u64` detik | hari | `/ 86_400` |
| Batas izin token | `u32` nomor ledger | tidak tampil | SDK: 5 detik per ledger + 10% |

Pembulatan selalu ke arah yang tidak merugikan pembeli melebihi bidnya: diskon dibulatkan ke atas, pembayaran ke bawah.

## 3. Layar dan aksi

### Baca (tanpa tanda tangan)

| Layar | Data di FE | Sumber |
| --- | --- | --- |
| Semua | saldo dana, `usdc` | `balance` di kedua token |
| `/home`, `/exit`, grafik minggu | `bids` milik orang lain | `ebb_book.book(fund)`, ambil `usable`, bukan `left` |
| `/exit` | `Quote` | `ebb_book.quote(fund, shares, seller)` |
| `/earn`, `/claims` | `orders` | `ebb_book.book(fund)`, disaring per pemilik |
| `/earn`, `/claims`, struk | `trades` | event `sold` dan `filled` |
| Jam issuer, "tunggu sampai" | `waitDays` | `nav_guard.payout_wait(fund)`, dihitung ulang di FE untuk hitung mundur |
| Nilai penuh | `NAV` | `nav_guard.nav(fund)` |
| `/proof` | alamat kontrak | `packages/sdk/src/deployment.json` |

### Tulis (satu tanda tangan per baris)

| Tombol | Aksi FE | Panggilan |
| --- | --- | --- |
| Open demo account | `connect()` | Friendbot, lalu `mock_funds.open_account(user)`, yang juga memanggil `mock_issuer` |
| Connect a wallet | `connectWallet(w)` | sama, kalau wallet belum punya akun BENJI |
| Reset demo | `reset()` | `mock_funds.open_account(user)`: saldo semua dana diisi lagi sampai jumlah awal |
| Confirm sale | `exit(quote)` | `ebb_book.exit(...)` |
| Place sell order | `queueSell(shares, days, toFund)` | `ebb_book.place_ask(...)`: yang cocok terjual, sisanya antre. Dengan `toFund`, sisanya dicairkan ke dana saat waktunya habis |
| Collect it myself | `cashIn(order)` | `ebb_book.cash_in(fund, ask_id)`. Biasanya sudah dilakukan server kita dalam semenit |
| Place buy order | `placeBid(usdc, base, rate, days)` | `ebb_book.place_bid(...)`, berlaku 1, 7 atau 30 hari. Izin USDC mengikuti order terbuka yang paling lama |
| Sell and send | `sellAndSend(quote, minUsdc, going)` | `payout_desk.sell_and_send(...)`: jual dan kirim sekaligus, atau tidak terjadi apa-apa. Lalu `delivery(hash)` ke API Circle setiap 4 detik sampai tiba |
| Send USDC | `sendAway(trade, amount, going)` | `payout_desk.send(from, amount, payout)`, lalu `delivery(hash)` yang sama |
| Cancel | `cancel(id)` | `cancel_ask` atau `cancel_bid` |
| Redeem at the fund (demo) | `redeem(fund, shares)` | BENJI: `mock_issuer.redeem(holder, shares)`. Dana lain: `mock_funds.redeem(holder, fund, shares)` |
| Fill with a test account | `meet(id)` | `POST /demo/meet`, akun demo yang bertransaksi |
| Try it (`/proof`) | `refusal()` | simulasi ke kontrak asli, tanpa mengirim |

## 4. Kontrak

### `ebb_book`

```rust
fn __constructor(admin: Address, guard: Address, usdc: Address, treasury: Address, min_order: i128);
fn add_fund(fund: Address, door: Option<Address>);           // hanya admin. door = tempat dana menerima saham kembali, tidak bisa diganti

fn place_bid(buyer: Address, fund: Address, max_usdc: i128, base_bps: u32, rate_bps: u32,
             expires_at: u64, allow: Allow) -> Placed;
fn place_ask(seller: Address, fund: Address, shares: i128, expires_at: u64, to_fund: bool, allow: Allow) -> Placed;
fn cash_in(fund: Address, ask_id: u64) -> i128;                             // siapa saja, setelah order to_fund berakhir
fn cancel_bid(buyer: Address, fund: Address, bid_id: u64);
fn cancel_ask(seller: Address, fund: Address, ask_id: u64);
fn cross(fund: Address, ask_id: u64, bid_id: u64) -> i128;                  // siapa saja, hanya bid tanpa diskon
fn prune_bid(fund: Address, bid_id: u64);                                   // siapa saja, bid kedaluwarsa atau kosong
fn prune_ask(fund: Address, ask_id: u64);
fn exit(seller: Address, fund: Address, shares: i128, min_usdc_out: i128,
        expires_at: u64, to: MuxedAddress) -> Quote;

fn quote(fund: Address, shares: i128, seller: Option<Address>) -> Quote;   // baca
fn book(fund: Address) -> Book;                                            // baca
```

Yang berbeda dari PRD, dan alasannya:

| Perubahan | Alasan dari FE |
| --- | --- |
| `allow` di `place_*` | `approve` ikut di dalam panggilan, jadi satu tanda tangan, bukan dua. Angkanya datang dari SDK supaya tanda tangan tidak batal saat bid lain terisi. |
| `place_ask` dan `place_bid` langsung mencocokkan | Layar menjanjikan "6,000 BENJI sells now, the rest waits". Tanpa ini perlu transaksi `cross` terpisah. |
| `quote` menerima `seller` | Bid milik penjual sendiri tidak boleh ikut dihitung. |
| `exit` mengembalikan `Quote` | Struk butuh rincian per pembeli. |
| `book` | Daftar antrean dan "Your place in line". |
| Maksimal 3 order per orang per dana | Tanpa ini satu orang bisa mengisi 4 tempat teratas dengan bid kecil dan menghalangi semua exit. |
| `min_order` | Alasan yang sama. |
| `to_fund` dan `cash_in` | Penjual cukup tanda tangan sekali: pembeli dulu, sisanya dibayar dana. Ebb tidak mengambil biaya, dan pembayaran di bawah 99% harga ditolak. Order seperti ini tetap di antrean 7 hari setelah berakhir, supaya tidak bisa dihapus orang lain sebelum dibayar. |

### `nav_guard`

```rust
fn __constructor(admin: Address);
fn add_fund(fund: Address, signers: Vec<NavSigner>, hours: Hours);    // hanya admin, juga untuk mengganti kunci
fn submit_nav(fund: Address, report: NavReport, sigs: Vec<NavSig>);   // siapa saja, asal 2 dari 3 tanda tangan sah
fn nav(fund: Address) -> NavReading;                                  // gagal kalau basi
fn payout_wait(fund: Address) -> u64;
```

Yang ditandatangani tiap sumber harga: XDR dari `(network_id, alamat nav_guard, fund, seq, as_of, price)`. Pesan yang sama ditandatangani dua kali: Ed25519 dan ML-DSA-65 (tahan komputer kuantum, konteks `ebb-nav-v1`). Keduanya wajib sah. Kontrak hanya menyimpan sha256 dari kunci ML-DSA (`pq_hash`), kuncinya dikirim bersama harga.

### Banyak dana

`ebb_book` dan `nav_guard` dari awal menerima banyak dana. `deployment.json` mendaftar enam: BENJI, USTBL, USDY, USTRY, CETES, TESOURO. Setiap dana punya token, harga dan antrean sendiri. Di SDK, `ebb.in("USDY")` adalah Ebb yang sama untuk dana itu.

`mock_funds` memerankan penerbit lima dana selain BENJI: `add_fund`, `open_account`, `redeem`, `set_holder`, `grant`, `funds`, `config`.

### `mock_issuer` (tiruan)

```rust
fn __constructor(admin: Address, guard: Address, fund: Address, usdc: Address);
fn open_account(user: Address);                 // trustline + izin + saldo uji, satu tanda tangan
fn redeem(holder: Address, shares: i128) -> i128;
fn set_holder(who: Address, allowed: bool);     // hanya admin
fn grant(to: Address, shares: i128, usdc: i128);// hanya admin, untuk akun demo
```

### `payout_desk`

```rust
fn __constructor(config: Config);
fn config() -> Config;                                                     // baca
fn sell_and_send(seller: Address, fund: Address, shares: i128, min_usdc_out: i128,
                 expires_at: u64, payout: Payout) -> Paid;
fn send(from: Address, amount: i128, payout: Payout) -> i128;

struct Config { book: Address, test_usdc: Address, circle_usdc: Address, messenger: Address, domains: Vec<u32> }
struct Payout { domain: u32, to: BytesN<20>, max_fee: i128 }
struct Paid   { sale: Map<Symbol, Val>, sent: i128 }                       // sale = jawaban `exit` dari book
```

`domain` adalah nomor jaringan milik Circle: Ethereum 0, Avalanche 1, Optimism 2, Arbitrum 3, Base 6, Polygon 7.

### Tipe

```rust
struct Allow   { amount: i128, until: u32 }
struct Placed  { id: u64, shares: i128, usdc: i128, resting: i128 }   // id 0 = tidak ada sisa
struct Fill    { bid: u64, buyer: Address, shares: i128, usdc: i128, discount: i128 }
struct Quote   { id: u64, shares: i128, gross: i128, crossed: i128, fee: i128, out: i128, short: i128,
                 fills: Vec<Fill>, nav: i128, wait: u64, at: u64 }
struct Bid     { id: u64, owner: Address, left: i128, base_bps: u32, rate_bps: u32, expires_at: u64 }
struct Ask     { id: u64, owner: Address, left: i128, expires_at: u64, to_fund: bool }
struct Book    { bids: Vec<BidView>, asks: Vec<AskView> }             // View = order + usable
struct Hours   { open: u32, close: u32, offset: i32, days: u32, settle: u64 }
struct NavReport  { seq: u64, as_of: u64 }
struct NavSigner  { key: BytesN<32>, pq_hash: BytesN<32> }
struct NavSig     { signer: BytesN<32>, price: i128, sig: BytesN<64>, pq_key: BytesN<1952>, pq_sig: BytesN<3309> }
struct NavReading { price: i128, seq: u64, as_of: u64, valid_until: u64 }
```

`exit.expires_at` = `quote.at + 60`. Kontrak menolak kalau lewat, dan juga kalau lebih dari 60 detik ke depan.

### Event

| Event | Topik | Data | Dipakai untuk |
| --- | --- | --- | --- |
| `sold` | fund, seller | id, shares, gross, fee, usdc | riwayat penjual |
| `filled` | fund, buyer | sale, bid, seller, shares, usdc, discount | riwayat pembeli, rincian struk |
| `placed` | fund, owner | id, buy, amount, base_bps, rate_bps, expires_at | antrean |
| `closed` | fund, owner | id | antrean |
| `cashed_in` | fund, owner | id, shares, usdc | riwayat penjual, "Paid by the fund" |
| `paid_out` (`payout_desk`) | from | domain, to, amount | jejak di explorer, belum dibaca aplikasi |
| `redeemed` (`mock_issuer`) | holder | shares, usdc | "Redeemed" |
| `redeemed` (`mock_funds`) | holder | fund, shares, usdc | "Redeemed" |
| `nav_set` (`nav_guard`) | fund | seq, price, as_of | riwayat harga |

## 5. Error

| Kode | Nama | Kontrak | Kalimat di layar |
| --- | --- | --- | --- |
| 100 | `NotRegistered` | semua | This fund is not listed on Ebb. |
| 102 | `NotFound` | book | This order was already filled or cancelled. |
| 103 | `NotEligible` | book | The fund has not approved this account. |
| 200 | `NavStale` | guard, book | The fund's price is too old. Selling is paused until the next one. |
| 201 | `NavStep` | guard | tidak tampil ke pengguna |
| 202 | `NavDisagree` | guard | tidak tampil ke pengguna |
| 203 | `NavOrder` | guard | tidak tampil ke pengguna |
| 204 | `BadSignature` | guard | tidak tampil ke pengguna |
| 300 | `QuoteExpired` | book | This price ran out. Get a new one. |
| 301 | `Slippage` | book | The payout fell below the amount you confirmed. Nothing was sold. |
| 302 | `NotFunded` | book | Your wallet does not hold enough for this order. |
| 303 | `NoLiquidity` | book | Buyers want less than this right now. |
| 304 | `BookFull` | book | The line is full. Offer a better price or come back later. |
| 305 | `NotAtNav` | book | tidak tampil ke pengguna |
| 306 | `StillGood` | book | tidak tampil ke pengguna |
| 307 | `TooManyOrders` | book | You already have 3 orders. Cancel one first. |
| 308 | `FundRefused` | book | The fund does not take these shares right now. They are still in your wallet. |
| 400 | `BadInput` | semua | Enter an amount of at least 10. |
| 500 | `BalanceChanged` | book | Ebb would have kept something. Nothing was moved. |
| 600 | `DeskEmpty` | desk | The reserve for payouts on other networks is empty right now. Nothing was moved. Choose Stellar instead. |
| 601 | `BadAmount` | desk | This amount does not cover Circle’s delivery fee. Nothing was moved. |
| 602 | `BadRecipient` | desk | That address cannot receive money. |
| 603 | `BadNetwork` | desk | Ebb does not pay out on that network. |

Kode 102, 203, 302, 304 sampai 308, dan 400 tidak ada di PRD.

**Catatan 204:** tanda tangan dari sumber yang tidak terdaftar atau ganda memberi kode 204. Tanda tangan yang isinya salah dihentikan host Stellar sebelum kontrak sempat memberi kode, jadi transaksinya tetap ditolak tetapi tanpa angka 204.

## 6. API (`apps/api`)

| Endpoint | Guna |
| --- | --- |
| `GET /health` | status, ledger terakhir yang dibaca, umur harga |
| `GET /trades?account=G...` | riwayat satu akun, bentuknya sama dengan `Trade` di FE |
| `POST /demo/meet` `{ side, id, fund }` (`fund` boleh kosong, artinya BENJI) | akun demo mengambil sisi lawan dari satu order |

Pekerjaan berkala: mencairkan order `to_fund` yang sudah berakhir, menerbitkan harga setelah jam tutup, menjaga bid demo tetap ada dan berisi, mencocokkan antrean yang baru terisi lagi.

## 7. Yang berubah di FE

1. Semua aksi menjadi `async`: ada keadaan menunggu tanda tangan, menunggu jaringan, dan gagal.
2. `trades[].id` diganti hash transaksi untuk alamat struk.
3. `simHash` dan teks "simulated" dihapus di bagian yang sudah nyata.
4. "Open demo account" membuat kunci testnet di browser itu sendiri. Hanya untuk uang uji.
5. `/proof`: USDC yang dipakai adalah **USDC uji buatan kita**, bukan milik Circle. Faucet Circle hanya memberi sedikit per permintaan, tidak cukup untuk saldo awal 50.000. Kontraknya sendiri menerima USDC mana pun saat deploy.
