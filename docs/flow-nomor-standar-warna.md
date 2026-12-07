# Nomor & Revisi Pembuatan Standar Warna

Dokumen ini untuk tim frontend & backend. Isinya format nomor standar warna, kapan nomor revisi dipakai, dan kapan tiket diperbarui alih-alih dibuat baru.

Kode: `controller/ppic/pembuatanStandarWarna/service/pembuatanSetandarWarnaService.js`

---

## 1. Format Nomor

| | Format | Contoh |
|---|---|---|
| Nomor baru | `CT-{inisial customer}{urut 3 digit}/CBL/{bulan}{2 digit tahun}` | `CT-SLS001/CBL/1226` |
| Revisi | `CT-{inisial}{urut}-{revisi}/CBL/{bulan}{tahun}` | `CT-SLS001-1/CBL/1226`, `CT-SLS001-2/CBL/1226` |

- **Inisial customer**: 3 huruf kapital dari kolom `inisial_customer` di master customer (`ms_customer`). Inisial wajib **unik** antar customer.
- **Nomor urut per customer**: tiap customer mulai dari `001`, lalu `002`, dan seterusnya. Customer lain punya urutan sendiri yang juga mulai dari `001`.
- Nomor urut **tidak reset per tahun**. Contoh: `CT-SLS005/CBL/1226` lalu `CT-SLS006/CBL/0127`.
- Nomor urut maksimal **999** per customer.
- Bulan/tahun diambil dari tanggal tiket dibuat. Tiket revisi **memakai bulan/tahun nomor awalnya**, bukan bulan revisi dibuat.
- Kolom `revisi`: `0` = nomor asli, `n` = revisi ke-n.
- Satu nomor mewakili satu produk dari satu customer. Karena satu `no_io` selalu untuk satu produk, aturan pengecekan berdasarkan `no_io` (bagian 2) tetap berlaku.

Urutan dihitung dari nomor terakhir dengan **inisial yang sama**. Kalau inisial customer diganti, nomor berikutnya mulai lagi dari `001` dengan inisial baru.

### Gagal membuat nomor baru

Tiket **tidak dibuat** (response `400`) jika nomor baru diperlukan tetapi:

| Kondisi | Pesan |
|---|---|
| Customer belum punya inisial | `Inisial customer <nama> belum diisi di master customer` |
| Customer tidak ditemukan | `Data customer tidak ditemukan, nomor standar warna tidak bisa dibuat` |
| Urut customer sudah 999 | `Nomor urut standar warna customer <inisial> sudah mencapai 999` |

Tiket dibuat otomatis saat LKH tahapan JO proof selesai. Jika gagal karena hal di atas, **penyelesaian LKH tahapan itu ikut dibatalkan** dan pesan di atas dikembalikan. Isi inisial customer dulu, lalu ulangi.

Pembaruan tiket yang masih berjalan dan pembuatan tiket revisi **tidak memerlukan inisial**, karena memakai nomor yang sudah ada.

### Data lama

Nomor lama berformat `CT-00001/CBL/0926` dan `CT-00001/05/26` **tidak dikonversi**.

- Nomor lama tidak memengaruhi urutan per customer. Nomor baru setiap customer mulai dari `001`.
- Jika tiket bernomor lama di-reject lalu dibuat ulang, nomor revisinya **tetap memakai format lama**: `CT-00007/CBL/0926` → `CT-00007-1/09/26`, `CT-00012/05/26` → `CT-00012-1/05/26`.

---

## 2. Pengecekan Tiket Sebelumnya (berdasarkan `no_io`)

Saat tiket standar warna dibuat (otomatis dari LKH tahapan produksi, atau dari reject + buat ulang), sistem mencari **tiket terakhir dengan `no_io` yang sama**.

Yang dicek adalah `no_io`, **bukan** `id_io`, karena IO minus punya `no_io` yang sama dengan `id` berbeda. `id_so` juga tidak ikut dicek. Jika IO tidak punya `no_io`, pengecekan memakai `id_io`.

| Tiket terakhir dengan `no_io` sama | Hasil |
|---|---|
| Tidak ada | **Nomor baru** |
| Masih berjalan (`is_active = true`, status bukan `approved` / `rejected`) | **Tiket itu diperbarui** dengan data JO/IO terbaru, tidak dibuat tiket baru |
| `rejected` + tidak aktif (reject **dengan** buat ulang) | **Nomor revisi**: nomor sama, `revisi + 1`, note reject ikut |
| `approved` | **Nomor baru** (IO minus / IO revisi wajib jalan proof dari awal) |
| `rejected` + masih aktif (reject final, **tanpa** buat ulang) | **Nomor baru** |

Saat tiket yang masih berjalan diperbarui, field berikut ikut diganti: `id_jo`, `id_io`, `id_so`, `id_customer`, `id_produk`, `no_jo`, `no_io`, `no_so`, `customer`, `produk`. `id_io` ikut diperbarui supaya approve/reject mengubah status proof IO yang terbaru (misal IO minus).

Response create untuk kasus ini: `message: "update revisi success"` dengan `no_standar_warna` dan `revisi` tiket yang diperbarui.

---

## 3. Contoh Alur

Customer **Sinar Lestari** (inisial `SLS`):

1. IO `IO-0123` (id 50) → JO selesai → tiket **`CT-SLS001/CBL/1226`**.
2. Tiket di-reject dengan buat ulang → tiket lama nonaktif, tiket **`CT-SLS001-1/CBL/1226`** dibuat.
3. IO minus `IO-0123` (id 61) → JO selesai, sementara `CT-SLS001-1` masih berjalan → `CT-SLS001-1` **diperbarui** (id_io jadi 61), tidak ada tiket baru.
4. `CT-SLS001-1` di-approve.
5. IO minus berikutnya `IO-0123` (id 70) → JO selesai di Januari 2027 → tiket terakhir sudah approved → **nomor baru** `CT-SLS002/CBL/0127`.
6. Customer lain, **Abadi Jaya** (inisial `ABJ`), tiket pertamanya → **`CT-ABJ001/CBL/0127`**.

---

## 4. Database

- Index `idx_pembuatan_standar_warna_no_io` pada kolom `no_io`, dibuat lewat migration `migrations/20261122100000-add-index-no-io-pembuatan-standar-warna.js`.
- Jalankan `npm run migrate` sebelum deploy (lihat `docs/migration.md`).
- `no_standar_warna` tetap unique (`uq_pembuatan_standar_warna_no`).
- Kolom `inisial_customer` (`VARCHAR(3)`, unique `uq_ms_customer_inisial_customer`) di `ms_customer`, dibuat lewat migration `migrations/20261207090000-add-inisial-customer-ke-ms-customer.js`.

## 5. Master Customer

`POST` (create) dan `PUT` (update) master customer menerima field `inisial_customer`:

- Opsional. Kalau tidak dikirim atau dikirim kosong, nilainya tidak berubah. Di create, nilainya `null`.
- Huruf kecil otomatis diubah menjadi kapital (`sls` → `SLS`).
- Harus tepat 3 huruf A–Z. Jika tidak, response `400`: `inisial customer harus 3 huruf (A-Z)`.
- Harus unik. Jika sudah dipakai, response `400`: `inisial customer SLS sudah dipakai oleh <nama customer>`.
- GET master customer: `inisial_customer` ikut di response dan bisa dicari lewat `search`.
