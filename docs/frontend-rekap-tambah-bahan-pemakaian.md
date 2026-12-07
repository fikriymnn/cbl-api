# Frontend: Qty Pcs & Rekap Tambah Bahan Pemakaian

Dokumen ini untuk tim frontend gudang RM / monitoring tambah bahan pemakaian. Ada dua perubahan:

1. GET tambah bahan pemakaian sekarang mengirim **`qty_pcs`** (qty druk dikonversi ke pcs).
2. Endpoint baru **rekap per bulan**, berisi total dan rekap defect (paling banyak di atas), per bulan dan keseluruhan.

Endpoint lain (create, edit, approve, reject, delete) tidak berubah.

---

## 1. `qty_pcs` di GET Tambah Bahan Pemakaian

`GET /gudangRM/tambahBahanPemakaian/:id?` (wajib login). Parameter tidak berubah.

Rumus:

```text
qty_pcs = qty_tambah_bahan_druk × (ukuran_cetak_isi_1 + ukuran_cetak_isi_2)
```

`ukuran_cetak_isi_1` dan `ukuran_cetak_isi_2` diambil dari **JO mounting yang dipilih** (`is_selected`) milik JO tersebut.

Field baru:

| Field | Letak | Keterangan |
|---|---|---|
| `isi_mounting` | data utama | `ukuran_cetak_isi_1 + ukuran_cetak_isi_2` dari mounting terpilih |
| `qty_pcs` | data utama | `qty_tambah_bahan_druk` data utama × `isi_mounting` |
| `qty_pcs` | tiap item `tambah_bahan_pemakaian_defect` | `qty_tambah_bahan_druk` defect × `isi_mounting` |

Contoh:

```json
{
  "id": 1,
  "id_jo": 10,
  "no_jo": "JO-2610-001",
  "qty_tambah_bahan_druk": 50,
  "qty_tambah_bahan_lp": 25,
  "isi_mounting": 4,
  "qty_pcs": 200,
  "tambah_bahan_pemakaian_defect": [
    { "id": 1, "kode": "D01", "deskripsi": "Warna belang", "qty_tambah_bahan_druk": 20, "qty_tambah_bahan_lp": 10, "qty_pcs": 80 },
    { "id": 2, "kode": "D05", "deskripsi": "Kotor", "qty_tambah_bahan_druk": 30, "qty_tambah_bahan_lp": 15, "qty_pcs": 120 }
  ]
}
```

Catatan:
- Kalau JO belum punya mounting yang dipilih, `isi_mounting` dan `qty_pcs` bernilai **0**. Sebaiknya tampilkan `-` atau beri keterangan, jangan hanya `0`.
- GET list dengan `page` + `limit` memang **tidak** menyertakan `tambah_bahan_pemakaian_defect`. Di mode itu `qty_pcs` hanya ada di data utama. Defect beserta `qty_pcs`-nya ada di GET by `id` dan GET tanpa `page`/`limit`.

---

## 2. Rekap per Bulan

`GET /gudangRM/tambahBahanPemakaian/rekap` (wajib login)

### 2.1 Query parameter

Filternya sama dengan GET biasa, tanpa `page`, `limit`, `sort_qty`, dan `sort_qty_field`. Ada dua parameter tambahan.

| Parameter | Keterangan |
|---|---|
| `start_date`, `end_date` | Rentang `tgl_request`. **Menentukan bulan yang tampil** (bagian 2.3) |
| `start_tgl_request`, `end_tgl_request` | Sama dengan di atas, dipakai kalau `start_date`/`end_date` kosong |
| `start_tgl_qc`, `end_tgl_qc` | Filter rentang `tgl_qc` |
| `start_tgl_gudang`, `end_tgl_gudang` | Filter rentang `tgl_gudang` |
| `status` | `request qc`, `approve qc`, `approve gudang`, `reject qc`, `reject gudang`. **Kalau kosong, data reject tidak dihitung** (bagian 2.4) |
| `status_tiket` | `incoming` / `history` |
| `search` | Cari di `no_jo` atau `nama_kertas` |
| `id_jo` | Filter satu JO |
| `id_kertas` | Filter satu kertas |
| `sort_rekap_field` | **Baru.** `pcs` (default), `druk`, atau `lp`. Menentukan urutan rekap defect **dan** dasar perhitungan `persen` |
| `detail` | **Baru.** `false` untuk tidak mengirim daftar data per bulan, hanya total dan rekap. Default: data ikut dikirim |

Contoh:

```text
GET /gudangRM/tambahBahanPemakaian/rekap?start_date=2026-08-01&end_date=2026-10-31&detail=false
```

### 2.2 Response

```json
{
  "status": 200,
  "success": true,
  "data": [
    {
      "bulan": "2026-08",
      "jumlah_data": 0,
      "total_qty_druk": 0,
      "total_qty_lp": 0,
      "total_qty_pcs": 0,
      "persen_dari_field": "qty_pcs",
      "rekap_defect": []
    },
    {
      "bulan": "2026-09",
      "jumlah_data": 18,
      "total_qty_druk": 700,
      "total_qty_lp": 350,
      "total_qty_pcs": 5600,
      "persen_dari_field": "qty_pcs",
      "rekap_defect": [
        { "id_kode_produksi": 3, "kode": "D01", "deskripsi": "Warna belang", "qty_druk": 400, "qty_lp": 200, "qty_pcs": 3200, "persen": 57.14 },
        { "id_kode_produksi": 7, "kode": "D05", "deskripsi": "Kotor", "qty_druk": 300, "qty_lp": 150, "qty_pcs": 2400, "persen": 42.86 }
      ]
    },
    {
      "bulan": "2026-10",
      "jumlah_data": 12,
      "total_qty_druk": 500,
      "total_qty_lp": 250,
      "total_qty_pcs": 4000,
      "persen_dari_field": "qty_pcs",
      "rekap_defect": [
        { "id_kode_produksi": 3, "kode": "D01", "deskripsi": "Warna belang", "qty_druk": 300, "qty_lp": 150, "qty_pcs": 2400, "persen": 60 },
        { "id_kode_produksi": 7, "kode": "D05", "deskripsi": "Kotor", "qty_druk": 200, "qty_lp": 100, "qty_pcs": 1600, "persen": 40 }
      ]
    }
  ],
  "grand_total": {
    "jumlah_data": 30,
    "total_qty_druk": 1200,
    "total_qty_lp": 600,
    "total_qty_pcs": 9600,
    "persen_dari_field": "qty_pcs",
    "rekap_defect": [
      { "id_kode_produksi": 3, "kode": "D01", "deskripsi": "Warna belang", "qty_druk": 700, "qty_lp": 350, "qty_pcs": 5600, "persen": 58.33 },
      { "id_kode_produksi": 7, "kode": "D05", "deskripsi": "Kotor", "qty_druk": 500, "qty_lp": 250, "qty_pcs": 4000, "persen": 41.67 }
    ]
  }
}
```

Field per bulan (`data[]`):

| Field | Keterangan |
|---|---|
| `bulan` | Format `YYYY-MM`. Diurutkan dari bulan terlama |
| `jumlah_data` | Jumlah data tambah bahan pemakaian di bulan itu |
| `total_qty_druk`, `total_qty_lp`, `total_qty_pcs` | Jumlah qty **dari defect** di bulan itu |
| `persen_dari_field` | Dasar perhitungan `persen`: `qty_pcs`, `qty_druk`, atau `qty_lp` (mengikuti `sort_rekap_field`) |
| `rekap_defect` | Defect yang digabung per kode, **paling banyak di atas** |
| `data` | Daftar data tambah bahan bulan itu, bentuknya sama dengan GET biasa (termasuk defect dan `qty_pcs`). **Tidak ada kalau `detail=false`** |

`grand_total` berisi field yang sama untuk **seluruh rentang**, tanpa `bulan` dan `data`. `persen` di `grand_total.rekap_defect` dihitung terhadap total keseluruhan, bukan per bulan.

Field `rekap_defect[]`:

| Field | Keterangan |
|---|---|
| `id_kode_produksi`, `kode`, `deskripsi` | Identitas defect |
| `qty_druk`, `qty_lp`, `qty_pcs` | Jumlah qty defect ini |
| `persen` | Porsi defect ini terhadap total, sesuai `persen_dari_field`, dibulatkan 2 desimal |

### 2.3 Aturan pengelompokan bulan

- Bulan ditentukan dari **`tgl_request`**. Filter `tgl_qc` / `tgl_gudang` hanya menyaring data, tidak mengubah pengelompokan.
- Kalau `start_date`/`end_date` (atau `start_tgl_request`/`end_tgl_request`) diisi, **semua bulan dalam rentang tetap tampil**, termasuk bulan tanpa data (angka 0 dan `rekap_defect: []`). Contoh: Agustus–Oktober selalu menghasilkan 3 bulan.
- Kalau rentang `tgl_request` tidak diisi, hanya bulan yang punya data yang tampil.

### 2.4 Data reject

Kalau `status` **tidak diisi**, data `reject qc` dan `reject gudang` **tidak dihitung**. Data `request qc`, `approve qc`, dan `approve gudang` tetap dihitung.

Untuk melihat rekap data reject, kirim `status` secara eksplisit, misalnya `?status=reject qc`.

> Aturan ini hanya berlaku di endpoint rekap. GET biasa tetap mengambil semua status kalau `status` kosong.

### 2.5 Hal yang perlu diperhatikan

- **Total dihitung dari defect**, bukan dari qty data utama. Kalau ada data tambah bahan yang defect-nya tidak lengkap, `total_qty_*` bisa lebih kecil dari jumlah `qty_tambah_bahan_*` data utama.
- `qty_pcs` bernilai 0 kalau JO belum punya mounting terpilih. Akibatnya total pcs dan `persen` (saat `sort_rekap_field=pcs`) bisa kurang dari kenyataan. Kalau total pcs 0, semua `persen` bernilai 0.
- Karena pembulatan, jumlah `persen` dalam satu rekap bisa sedikit berbeda dari 100 (misalnya 99.99 atau 100.01).
- Defect yang `id_kode_produksi`-nya kosong digabung berdasarkan `kode` + `deskripsi`.
- Untuk rentang panjang, gunakan `detail=false` agar response lebih ringan. Ambil detail per bulan hanya saat dibutuhkan, misalnya lewat GET biasa dengan `start_date`/`end_date` bulan tersebut.

### 2.6 Error

Kalau terjadi error server, response `500`:

```json
{ "status": 500, "success": false, "message": "<pesan error>" }
```

---

## 3. Saran Tampilan

```text
Filter: [Periode: Agu 2026 – Okt 2026] [Status ▾] [Kertas ▾] [Cari JO/kertas]  Urutkan: (•) Pcs ( ) Druk ( ) LP

┌─ Keseluruhan ───────────────────────────────────────────────┐
│ 30 data · 1.200 druk · 600 lp · 9.600 pcs                   │
│ Kode  Deskripsi      Druk   LP    Pcs     %                 │
│ D01   Warna belang    700   350   5.600   58,33%  ███████░  │
│ D05   Kotor           500   250   4.000   41,67%  █████░░░  │
└─────────────────────────────────────────────────────────────┘

▸ Agustus 2026   0 data
▾ September 2026 18 data · 700 druk · 350 lp · 5.600 pcs
   Kode  Deskripsi      Druk   LP    Pcs     %
   D01   Warna belang    400   200   3.200   57,14%
   D05   Kotor           300   150   2.400   42,86%
   [Lihat detail data]
▸ Oktober 2026   12 data · 500 druk · 250 lp · 4.000 pcs
```

- Tampilkan `grand_total` di atas sebagai ringkasan keseluruhan.
- Tiap bulan bisa dibuat accordion. Format `bulan` (`2026-09`) menjadi nama bulan, misalnya `September 2026`.
- Kolom `%` cocok ditampilkan sebagai bar (pareto). Labelnya sesuaikan dengan `persen_dari_field` (misalnya "% dari pcs").
- Saat user mengganti pilihan "Urutkan", panggil ulang endpoint dengan `sort_rekap_field` baru, karena urutan **dan** persen ikut berubah.

---

## 4. Checklist Perubahan Frontend

- [ ] Tampilkan `qty_pcs` (dan opsional `isi_mounting`) di list / detail tambah bahan pemakaian
- [ ] Tampilkan `qty_pcs` per defect di detail tambah bahan pemakaian
- [ ] Tampilkan `-` atau keterangan saat `isi_mounting` = 0 (JO belum punya mounting terpilih)
- [ ] Halaman rekap: filter sama seperti list + pilihan urutan (`sort_rekap_field`)
- [ ] Ringkasan keseluruhan dari `grand_total` + `grand_total.rekap_defect`
- [ ] Rekap per bulan dari `data[]`, termasuk bulan tanpa data
- [ ] Kolom persen mengikuti `persen_dari_field`
- [ ] Pakai `detail=false` untuk tampilan ringkasan; ambil detail hanya saat dibutuhkan
- [ ] Tampilkan `message` saat response error
