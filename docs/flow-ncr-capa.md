# Flow NCR dan CAPA

Dokumen ini untuk tim frontend. Isinya alur tiket, aturan terbentuknya NCR dan CAPA, endpoint, payload, dan aturan tampilan yang perlu diikuti.

---

## 1. Konsep Singkat

| | NCR (Non-Conformance Report) | CAPA (Corrective and Preventive Action) |
|---|---|---|
| Tujuan | Mencatat ketidaksesuaian | Mencatat penyebab, perbaikan, dan pencegahannya |
| Dibuat oleh | Otomatis dari modul lain, atau manual | Otomatis dari NCR, tidak ada input manual |
| Isi | Header + divisi tujuan + poin ketidaksesuaian | Header per divisi + poin ketidaksesuaian |
| Pemeriksa | QA lalu MR | Divisi mengisi, lalu QA dan MR memverifikasi |
| Nomor | `NCR-0001/CBL/1126` | `CAPA-0001/CBL/1126` |

Alur besarnya:

```
[Sumber: inspeksi, kendala LKH, maintenance, manual]
                     │
                     ▼
                [NCR terbentuk]
                     │
                     ▼
              [Validasi QA] ──tidak sesuai──► di tolak qa (history)
                     │ sesuai
                     ▼
              [Validasi MR] ──tidak sesuai──► di tolak mr (history)
                     │ sesuai
                     ├── tipe frekuensi, belum melewati batas ──► selesai (history, tanpa CAPA)
                     ▼
     [CAPA dibuat, satu tiket per divisi]
                     │
                     ▼
     [Divisi mengisi analisa dan perbaikan]      ◄────────┐
                     │                                    │
                     ▼                                    │ tidak sesuai
              [Verifikasi QA] ────────────────────────────┤ (di tolak qa / di tolak mr)
                     │ sesuai                             │
                     ▼                                    │
              [Verifikasi MR] ────────────────────────────┘
                     │ sesuai
                     ▼
              di teruskan (history)
```

---

## 2. Sumber dan Tipe NCR

Tipe tersimpan di `tipe_ncr` dan bisa dipakai sebagai filter.

| `tipe_ncr` | Sumber | Syarat NCR terbentuk | Batas diambil dari |
|---|---|---|---|
| `qty` | Selesai inspeksi Cetak, Coating, Pond, Lem, Rabut, Ampar Lem | `defect / pcs x 100 >= persen_kriteria`, dihitung per kode masalah, dan sumber masalah bukan `Mesin` | `id_kriteria_qty_produksi` di master kode produksi, dibaca backend saat inspeksi selesai |
| `frekuensi` | QC memvalidasi tiket Kendala LKH atau Maintenance | Selalu terbentuk di setiap validasi. Batas hanya menentukan apakah CAPA dibuat (lihat bagian 3) | `id_kriteria_frekuensi_produksi` di master kode produksi |
| `waktu` | Analisis Maintenance selesai (bukan rework), atau tiket Kendala LKH ditutup | Durasi pengerjaan (menit) melebihi batas | `id_kriteria_waktu_produksi` di master kode produksi |
| `manual` | `POST /ncr` | Tanpa syarat | – |

Catatan:

- `kategori_laporan` berbeda dari tipe. Untuk `qty` isinya sumber masalah, untuk `frekuensi` dan `waktu` isinya jenis kendala, dan untuk `manual` isinya dari input user.
- NCR `frekuensi` selalu divalidasi QA dan MR. Kolom `melebihi_batas` menandai apakah batas sudah terlewati saat NCR dibuat.
- Defect bersumber `Mesin` pada inspeksi belum menghasilkan tiket apa pun.
- Pada tiket Kendala LKH dan Maintenance, batas disalin saat tiket dibuat. Perubahan master hanya berlaku untuk tiket baru.

---

## 3. Syarat Menjadi CAPA

| Tipe NCR | Syarat |
|---|---|
| `frekuensi`, batas terlewati | QA memvalidasi `sesuai`, lalu MR memvalidasi `sesuai`. Batas terlewati jika jumlah tiket tervalidasi dengan kode yang sama pada bulan berjalan, ditambah tiket ini, lebih besar dari batas. |
| `frekuensi`, batas belum terlewati | **Tidak dibuat.** NCR tetap divalidasi QA dan MR. Jika MR memvalidasi `sesuai`, status NCR menjadi `selesai`. |
| `qty`, `waktu`, `manual` | QA memvalidasi `sesuai`, lalu MR memvalidasi `sesuai`. |

Berlaku untuk semua tipe:

- NCR harus punya minimal satu divisi tujuan. Tiap divisi menjadi **satu tiket CAPA**, dengan poin ketidaksesuaiannya masing-masing.
- CAPA menyimpan `id_ncr`, jadi NCR asalnya bisa diambil lewat `GET /ncr/:id`.

> Relasi `qa` dan `mr` bernilai `null` sampai tiket divalidasi. Pastikan tampilan tidak error.

---

## 4. Autentikasi dan Format Response

Semua endpoint NCR dan CAPA wajib login, memakai cookie `access_token`. Pastikan request mengirim cookie (`withCredentials: true` atau yang setara).

| Kondisi | HTTP | Body |
|---|---|---|
| Belum login | 500 | `{ "msg": "pliss login" }` |
| Token tidak valid | 403 | `{ "status_code": 403, "message": "Access token invalid." }` |
| Validasi atau status tidak sesuai | 400 | `{ "msg": "..." }` |
| Error server | 500 | `{ "msg": "..." }` |
| Create atau update berhasil | 201 | `{ "msg": "create success" }` atau `{ "msg": "update success" }` |

---

## 4a. Tujuan Tiket: Divisi (sebelumnya Department)

Sejak migration `20261214090000-add-divisi-tujuan-ke-tiket-mtc-kendala-ncr-capa`, tujuan tiket diambil dari **divisi** (`ms_divisi`), bukan department:

```
ms_kode_produksi.target_divisi -> tiket Maintenance / Kendala LKH -> NCR -> CAPA
```

Daftar lengkap perubahan untuk frontend (master, tiket Maintenance, Kendala LKH, checklist) ada di [frontend-divisi-tujuan-tiket.md](frontend-divisi-tujuan-tiket.md).

| Tabel | Kolom baru | Relasi di response |
|---|---|---|
| `ms_kode_produksi` | `target_divisi` | - |
| `ticket_mtc_department` | `id_divisi`, `divisi` | `data_divisi` (sebelumnya `data_department`) |
| `kendala_lkh_department` | `id_divisi`, `divisi` | `data_divisi` (sebelumnya `data_department`) |
| `kendala_lkh_tiket` | `id_divisi`, `divisi` | - |
| `ncr_Department` | `id_divisi`, `divisi` | `data_divisi` (sebelumnya `data_department`) |
| `capa_tiket` | `id_divisi`, `divisi` | - |

Catatan:

- Kolom `id_department` / `department` **tetap ada** dan tetap dikembalikan. Tiket yang dibuat sebelum perubahan hanya berisi department (divisi `null`), dan data lama tidak dikonversi. Tampilkan `divisi ?? department`.
- NCR `qty` dari inspeksi QC **masih memakai department** (belum diganti), jadi baris `data_divisi` miliknya berisi `id_department` / `department`, dan CAPA turunannya juga.
- Body create: `data_divisi: [{ id_divisi, divisi }]` untuk `POST` tiket maintenance dan kendala LKH; NCR manual lihat 5.3.
- Filter `id_divisi` (boleh dipisah koma) tersedia di `GET` tiket kendala LKH, NCR, dan CAPA. Filter `id_department` tetap ada untuk tiket lama.
- `department_pelapor` tidak berubah: isinya bagian pelapor, bukan tujuan tiket.
- `ncr_ketidaksesuaian.id_department` adalah id baris `ncr_Department`, bukan id master. Tidak ikut berubah.

---

## 5. NCR

### 5.1 Status dan Tiket

| Aksi | Endpoint | `status` hasil | `bagian_tiket` hasil |
|---|---|---|---|
| Create | `POST /ncr` atau otomatis | `menunggu validasi qa` | `incoming` |
| QA sesuai | `PUT /ncr/validasiQa/:id` | `menunggu validasi mr` | `incoming` |
| QA tidak sesuai | `PUT /ncr/validasiQa/:id` | `di tolak qa` | `history` |
| MR sesuai | `PUT /ncr/validasiMr/:id` | `di teruskan ke capa` | `history` |
| MR sesuai, tipe `frekuensi` belum melewati batas | `PUT /ncr/validasiMr/:id` | `selesai` (tanpa CAPA) | `history` |
| MR tidak sesuai | `PUT /ncr/validasiMr/:id` | `di tolak mr` | `history` |

Tombol yang ditampilkan:

- `menunggu validasi qa` → **Sesuai** / **Tidak Sesuai** untuk QA
- `menunggu validasi mr` → **Sesuai** / **Tidak Sesuai** untuk MR
- Status lain → hanya lihat

Backend menolak validasi yang tidak sesuai tahapnya dengan HTTP 400. Tampilkan `msg` ke user lalu muat ulang data.

### 5.2 List dan Detail

`GET /ncr/:id?`

| Param | Keterangan |
|---|---|
| `page` + `limit` | Pagination. **Harus dikirim berpasangan.** |
| `status` | Filter status |
| `bagian_tiket` | `incoming` atau `history` |
| `tipe_ncr` | `frekuensi`, `qty`, `waktu`, atau `manual` |
| `tanggal` | Format `YYYY-MM-DD`, mencakup satu hari penuh |
| `id_user` | Filter `id_pelapor` |
| `id_pelapor_p1` | Filter `id_pelapor_p1` |
| `id_divisi` | ID divisi tujuan, boleh lebih dari satu: `?id_divisi=11,24` (cocok dengan `divisi_bawahan` user) |
| `divisi` | Nama divisi tujuan |
| `divisi_bawahan` | `true`: hanya NCR untuk divisi bawahan user login (dibaca dari data user terbaru, bukan dari token). Jika `id_divisi` ikut dikirim, hasilnya dibatasi ke divisi yang juga ada di divisi bawahan. User tanpa divisi bawahan mendapat `{ "data": [], "total_page": 0 }` |
| `id_department`, `department` | Hanya untuk NCR lama dan NCR dari inspeksi QC (lihat bagian 4a) |

Filter divisi/department mengembalikan NCR yang **salah satu** tujuannya cocok, dan `data_divisi` tetap dikembalikan lengkap.

Bentuk response:

| Request | Response | Relasi |
|---|---|---|
| Dengan `page` + `limit` | `data` + `total_page` | Lengkap |
| Dengan filter, tanpa pagination | `data` + `total_page: null` | Lengkap |
| `:id` tanpa query | `data` berupa satu object | Lengkap |
| Tanpa apa pun | `data` | **Tidak ada relasi** |

Kalau `:id` dikirim bersama filter atau pagination, `:id` diabaikan. Untuk detail, panggil `:id` tanpa query.

Relasi lengkap: `pelapor`, `qa`, `mr`, dan `data_divisi[].data_ketidaksesuaian`.

```json
{
  "data": {
    "id": 12,
    "no_ncr": "NCR-0001/CBL/1126",
    "tipe_ncr": "qty",
    "melebihi_batas": false,
    "kategori_laporan": "man",
    "status": "menunggu validasi qa",
    "bagian_tiket": "incoming",
    "tanggal": "2026-11-09T02:15:00.000Z",
    "id_jo": 100,
    "id_io": 55,
    "no_jo": "JO-001",
    "no_io": "IO-001",
    "nama_produk": "Box A",
    "qty_defect": 25,
    "nama_pelapor": "Nama QC",
    "department_pelapor": "QUALITY CONTROL",
    "catatan_qa": null,
    "catatan_mr": null,
    "pelapor": {},
    "qa": null,
    "mr": null,
    "data_divisi": [
      {
        "id": 30,
        "id_divisi": 11,
        "divisi": "Maintenance",
        "id_department": null,
        "department": null,
        "data_ketidaksesuaian": [
          { "id": 40, "ketidaksesuaian": "Isi temuan", "file": null }
        ]
      }
    ]
  }
}
```

### 5.3 Create Manual

`POST /ncr`

```json
{
  "kategori_laporan": "Material",
  "id_pelapor": 5,
  "id_pelapor_p1": 6,
  "nama_pelapor": "Nama Pelapor",
  "department_pelapor": "QUALITY CONTROL",
  "no_jo": "JO-001",
  "no_io": "IO-001",
  "nama_produk": "Box A",
  "data_divisi": [
    {
      "id_divisi": 11,
      "divisi": "Maintenance",
      "ketidaksesuaian": [
        { "ketidaksesuaian": "Isi temuan" }
      ]
    }
  ]
}
```

- `no_ncr`, `tanggal`, `status`, `tipe_ncr`, `id_jo`, dan `id_io` diisi otomatis. Jangan dikirim.
- `id_jo` dan `id_io` dicari dari `no_jo` dan `no_io`, dan bernilai `null` jika nomornya tidak ditemukan.
- `data_divisi` wajib berupa array. Isi minimal satu divisi, kalau tidak NCR tidak akan menghasilkan CAPA.
- `file` tidak disimpan saat create. Lampiran dikirim lewat update.

### 5.4 Update

`PUT /ncr/:id`

```json
{
  "kategori_laporan": "Material",
  "no_jo": "JO-001",
  "no_io": "IO-001",
  "nama_produk": "Box A",
  "data_divisi": [
    {
      "id": 30,
      "id_divisi": 11,
      "divisi": "Maintenance",
      "data_ketidaksesuaian": [
        { "id": 40, "ketidaksesuaian": "Isi temuan", "file": "nama-file.jpg" }
      ]
    }
  ]
}
```

- Nama field berbeda dari create: `ketidaksesuaian` menjadi `data_ketidaksesuaian`, dan tiap baris wajib punya `id`.
- `data_divisi` boleh tidak dikirim jika hanya mengubah header.
- Endpoint ini hanya mengubah baris yang sudah ada, tidak menambah atau menghapus.
- **Jangan mengirim `status`.** Perubahan status hanya lewat endpoint validasi.

Untuk mengubah divisi satu baris saja: `PUT /ncr/department/:id` (`:id` = `data_divisi[].id`) dengan body `{ "id_divisi": 11, "divisi": "Maintenance" }`.

### 5.5 Validasi QA dan MR

| Aksi | Endpoint | Body |
|---|---|---|
| Validasi QA | `PUT /ncr/validasiQa/:id` | `{ "status": "sesuai", "catatan_qa": "..." }` |
| Validasi MR | `PUT /ncr/validasiMr/:id` | `{ "status": "sesuai", "catatan_mr": "..." }` |

- Nilai selain `sesuai` dianggap menolak. Gunakan `tidak sesuai`.
- `catatan_qa` dan `catatan_mr` opsional, maksimal 255 karakter.
- User penilai diambil dari token.

| Kondisi | HTTP | Pesan |
|---|---|---|
| Status tiket bukan tahap QA | 400 | `tiket tidak dalam status menunggu validasi qa` |
| Status tiket bukan tahap MR | 400 | `tiket tidak dalam status menunggu validasi mr` |

### 5.6 Rekap per Divisi

`GET /ncr/rekap/divisi`

Rekap NCR per divisi tujuan dalam satu rentang tanggal, dibagi per bulan, beserta daftar tiketnya. Ada juga rekap keseluruhan (gabungan semua divisi).

| Param | Keterangan |
|---|---|
| `start_date`, `end_date` | **Wajib.** Format `YYYY-MM-DD`, berdasarkan `tanggal` NCR. Rentang boleh lebih dari satu bulan |
| `id_divisi` | Filter divisi, boleh beberapa sekaligus dengan dipisah koma: `?id_divisi=11,24`. Tanpa param ini semua divisi diambil |
| `divisi_bawahan` | `true`: hanya divisi bawahan user login, aturannya sama dengan 5.2. Bisa digabung dengan `id_divisi` |
| `tipe_ncr` | `frekuensi`, `qty`, `waktu`, atau `manual` |
| `status` | Filter satu status |
| `bagian_tiket` | `incoming` atau `history` |

> **Untuk frontend:** isi `start_date` dan `end_date` dengan **bulan berjalan** sebagai default saat halaman dibuka, yaitu tanggal 1 sampai tanggal terakhir bulan ini (contoh Desember 2026: `start_date=2026-12-01&end_date=2026-12-31`). Tanpa keduanya, request ditolak.

Contoh: `GET /ncr/rekap/divisi?start_date=2026-11-01&end_date=2026-12-31&id_divisi=11,24`

```json
{
  "start_date": "2026-11-01",
  "end_date": "2026-12-31",
  "bulan": ["2026-11", "2026-12"],
  "keseluruhan": {
    "total": 9,
    "per_status": {
      "menunggu validasi qa": 4,
      "menunggu validasi mr": 0,
      "di tolak qa": 0,
      "di tolak mr": 0,
      "di teruskan ke capa": 4,
      "selesai": 1
    },
    "per_bulan": [
      { "bulan": "2026-11", "total": 8, "per_status": { "menunggu validasi qa": 3, "...": 0 } },
      { "bulan": "2026-12", "total": 1, "per_status": { "menunggu validasi qa": 1, "...": 0 } }
    ]
  },
  "data": [
    {
      "id_divisi": 11,
      "divisi": "Maintenance",
      "total": 6,
      "per_status": {
        "menunggu validasi qa": 3,
        "menunggu validasi mr": 0,
        "di tolak qa": 0,
        "di tolak mr": 0,
        "di teruskan ke capa": 2,
        "selesai": 1
      },
      "per_bulan": [
        {
          "bulan": "2026-11",
          "total": 5,
          "per_status": { "menunggu validasi qa": 2, "...": 0 },
          "tiket": []
        },
        {
          "bulan": "2026-12",
          "total": 1,
          "per_status": { "menunggu validasi qa": 1, "...": 0 },
          "tiket": [
            {
              "id": 14,
              "no_ncr": "NCR-0001/CBL/1226",
              "tanggal": "2026-12-08T07:04:16.000Z",
              "tipe_ncr": "waktu",
              "melebihi_batas": false,
              "kategori_laporan": "Mesin",
              "status": "menunggu validasi qa",
              "bagian_tiket": "incoming",
              "no_jo": "JO-00806/06/2026",
              "no_io": "IO-00394/05/26",
              "nama_produk": "Box A",
              "qty_defect": null,
              "nama_pelapor": "Nama QC",
              "catatan_qa": null,
              "catatan_mr": null,
              "ketidaksesuaian": [
                { "id": 18, "ketidaksesuaian": "Isi temuan", "file": null }
              ]
            }
          ]
        }
      ]
    }
  ]
}
```

(`"...": 0` di contoh hanya penyingkat. Response asli selalu berisi semua status.)

- `bulan` berisi semua bulan dalam rentang, format `YYYY-MM`. `per_bulan`, baik di `keseluruhan` maupun di tiap divisi, selalu berisi semua bulan tersebut dengan urutan yang sama. Bulan tanpa NCR bernilai 0, jadi aman dipakai langsung untuk tabel/grafik.
- Bulan pertama dan terakhir mengikuti tanggal yang dikirim. Contoh `start_date=2026-11-15` berarti bulan `2026-11` hanya menghitung tanggal 15–30.
- `data` hanya berisi divisi yang **punya NCR** dalam rentang dan filter, diurutkan dari `total` terbesar. Divisi tanpa NCR tidak muncul.
- `tiket` ada di tiap `per_bulan` milik divisi, diurutkan dari `tanggal` terbaru. `ketidaksesuaian` hanya berisi poin milik divisi tersebut.
- NCR dengan dua divisi tujuan muncul di **kedua** divisi. Di `keseluruhan`, NCR tersebut dihitung sekali, jadi jumlah `total` semua divisi bisa lebih besar dari `keseluruhan.total`.
- NCR yang tujuannya masih department (NCR lama dan NCR dari inspeksi QC) **tidak ikut direkap**.
- `per_status` selalu berisi enam status di atas. Status lain yang ada di data lama ikut muncul sebagai key tambahan.
- User tanpa divisi bawahan dengan `divisi_bawahan=true` mendapat `keseluruhan` bernilai 0 dan `data: []`.

| Kondisi | HTTP | Pesan |
|---|---|---|
| `start_date` / `end_date` tidak dikirim | 400 | `start_date dan end_date wajib di isi` |
| Format bukan `YYYY-MM-DD` | 400 | `format start_date dan end_date harus YYYY-MM-DD` |
| Tanggal tidak ada (mis. `2026-02-30`) | 400 | `start_date atau end_date bukan tanggal yang valid` |
| `start_date` > `end_date` | 400 | `start_date tidak boleh lebih besar dari end_date` |
| `id_divisi` bukan angka | 400 | `id_divisi tidak valid` |

---

## 6. CAPA

### 6.1 Status dan Tiket

| Aksi | Endpoint | `status` hasil | `bagian_tiket` hasil |
|---|---|---|---|
| Terbentuk dari NCR | otomatis | `incoming` | `incoming` |
| Divisi submit | `POST /capa/submit/:id` | `menunggu verifikasi qa` | tetap |
| QA sesuai | `PUT /capa/verifikasiQa/:id` | `menunggu verifikasi mr` | `incoming` |
| QA tidak sesuai | `PUT /capa/verifikasiQa/:id` | `di tolak qa` | `incoming` |
| MR sesuai | `PUT /capa/verifikasiMr/:id` | `di teruskan` | `history` |
| MR tidak sesuai | `PUT /capa/verifikasiMr/:id` | `di tolak mr` | `incoming` |

> Backend **belum memvalidasi** status saat transisi CAPA. FE wajib menampilkan tombol sesuai status:
> - `incoming` / `di tolak qa` / `di tolak mr` → form isian dan tombol **Submit** untuk divisi
> - `menunggu verifikasi qa` → **Sesuai** / **Tidak Sesuai** untuk QA
> - `menunggu verifikasi mr` → **Sesuai** / **Tidak Sesuai** untuk MR
> - `di teruskan` → hanya lihat

Saat tiket ditolak, tampilkan `catatan_verifikasi_qa` atau `catatan_verifikasi_mr` agar divisi tahu yang harus diperbaiki.

### 6.2 List dan Detail

`GET /capa/:id?`

| Param | Keterangan |
|---|---|
| `page` + `limit` | Pagination. **Harus dikirim berpasangan.** |
| `status` | Filter status |
| `statusNotEqual` | Kecualikan satu status. Menggantikan `status` jika dikirim bersamaan |
| `bagian_tiket` | `incoming` atau `history` |
| `tanggal` | Format `YYYY-MM-DD`, mencakup satu hari penuh |
| `id_divisi` | ID divisi, boleh lebih dari satu: `?id_divisi=11,24` |
| `divisi` | Nama divisi |
| `id_department`, `department` | Hanya untuk CAPA dari NCR lama / inspeksi QC |
| `divisi_bawahan` | `true`: hanya CAPA untuk divisi bawahan user login. Aturannya sama dengan NCR (5.2). User tanpa divisi bawahan mendapat `{ "data": [], "total_page": 0 }` |

Bentuk response sama dengan NCR. Relasi lengkap: `pelapor`, `qa`, `mr`, `data_ketidaksesuaian`. Request tanpa filter, pagination, dan `:id` hanya menyertakan `pelapor`.

```json
{
  "data": {
    "id": 21,
    "id_ncr": 12,
    "no_capa": "CAPA-0001/CBL/1126",
    "status": "incoming",
    "bagian_tiket": "incoming",
    "id_divisi": 11,
    "divisi": "Maintenance",
    "id_department": null,
    "department": null,
    "nama_pelapor": "Nama QC",
    "tanggal_lapor": "2026-11-09T02:15:00.000Z",
    "tanggal": "2026-11-09T05:00:00.000Z",
    "kategori_laporan": "man",
    "id_jo": 100,
    "id_io": 55,
    "no_jo": "JO-001",
    "no_io": "IO-001",
    "nama_produk": "Box A",
    "nama_inspektor": null,
    "catatan_qa": null,
    "catatan_mr": null,
    "catatan_verifikasi_qa": null,
    "catatan_verifikasi_mr": null,
    "data_ketidaksesuaian": [
      {
        "id": 70,
        "ketidaksesuaian": "Isi temuan",
        "file": null,
        "analisa_penyebab": null,
        "tindakan_perbaikan": null,
        "pencegahan": null,
        "pencegahan_efektif_dilakukan": null,
        "tanggal_pencegahan_efektif_dilakukan": null,
        "keterangan_ketidak_sesuaian": null
      }
    ]
  }
}
```

### 6.3 Submit oleh Divisi

`POST /capa/submit/:id`

```json
{
  "nama_inspektor": "Nama Pengisi",
  "data_ketidaksesuaian": [
    {
      "id": 70,
      "analisa_penyebab": "...",
      "tindakan_perbaikan": "...",
      "pencegahan": "...",
      "pencegahan_efektif_dilakukan": "...",
      "tanggal_pencegahan_efektif_dilakukan": "2026-11-20",
      "keterangan_ketidak_sesuaian": "..."
    }
  ]
}
```

- Kirim **semua** poin milik tiket, masing-masing dengan `id`.
- Kirim hanya field di atas, karena backend menyimpan isi tiap poin apa adanya.
- `analisa_penyebab`, `tindakan_perbaikan`, dan `pencegahan` maksimal 255 karakter.

| Field kosong | Pesan (HTTP 400) |
|---|---|
| `analisa_penyebab` | `analisa penyebab wajib di isi` |
| `tindakan_perbaikan` | `tindakan perbaikan wajib di isi` |
| `pencegahan` | `pencegahan wajib di isi` |
| `pencegahan_efektif_dilakukan` | `pencegahan efektif dilakukan wajib di isi` |

Pengecekan backend hanya untuk nilai `null` atau tidak terkirim, jadi string kosong tetap lolos. FE sebaiknya memvalidasi input kosong.

### 6.4 Verifikasi QA dan MR

| Aksi | Endpoint | Body |
|---|---|---|
| Verifikasi QA | `PUT /capa/verifikasiQa/:id` | `{ "status": "sesuai", "catatan_verifikasi_qa": "..." }` |
| Verifikasi MR | `PUT /capa/verifikasiMr/:id` | `{ "status": "sesuai", "catatan_verifikasi_mr": "..." }` |

Nilai selain `sesuai` dianggap menolak. Gunakan `tidak sesuai`.

### 6.5 Rekap per Divisi

`GET /capa/rekap/divisi`

Bentuk, param, aturan, dan pesan error **sama dengan rekap NCR (5.6)**, dengan perbedaan berikut:

| | Rekap NCR | Rekap CAPA |
|---|---|---|
| Tanggal acuan `start_date` / `end_date` dan pembagian bulan | `tanggal` NCR | `tanggal` CAPA (saat CAPA terbentuk) |
| `tipe_ncr` | Tipe NCR | Tipe NCR asal CAPA |
| `status` / isi `per_status` | Status NCR | `incoming`, `menunggu verifikasi qa`, `menunggu verifikasi mr`, `di tolak qa`, `di tolak mr`, `di teruskan` |
| Tiket di banyak divisi | Bisa (satu NCR banyak divisi) | Tidak, satu CAPA satu divisi, jadi jumlah `total` semua divisi = `keseluruhan.total` |

> **Untuk frontend:** sama seperti rekap NCR, default `start_date` dan `end_date` ke bulan berjalan (tanggal 1 sampai tanggal terakhir bulan ini).

Contoh: `GET /capa/rekap/divisi?start_date=2026-12-01&end_date=2026-12-31&id_divisi=11,24`

Isi satu tiket di `data[].per_bulan[].tiket`:

```json
{
  "id": 4,
  "id_ncr": 5,
  "no_capa": "CAPA-0004/CBL/1126",
  "no_ncr": "NCR-0005/CBL/1126",
  "tipe_ncr": "qty",
  "tanggal": "2026-11-12T06:54:24.000Z",
  "tanggal_lapor": "2026-11-09T02:16:31.000Z",
  "kategori_laporan": "Material",
  "status": "incoming",
  "bagian_tiket": "incoming",
  "no_jo": "JO-00806/06/2026",
  "no_io": "IO-00394/05/26",
  "nama_produk": "Box A",
  "nama_pelapor": "Nama QC",
  "nama_inspektor": null,
  "catatan_verifikasi_qa": null,
  "catatan_verifikasi_mr": null,
  "ketidaksesuaian": [
    {
      "id": 4,
      "ketidaksesuaian": "Isi temuan",
      "file": null,
      "analisa_penyebab": null,
      "tindakan_perbaikan": null,
      "pencegahan": null,
      "pencegahan_efektif_dilakukan": null,
      "tanggal_pencegahan_efektif_dilakukan": null,
      "keterangan_ketidak_sesuaian": null
    }
  ]
}
```

- `no_ncr` dan `tipe_ncr` diambil dari NCR asal, bernilai `null` untuk CAPA lama tanpa `id_ncr`.
- CAPA yang tujuannya masih department (CAPA lama / dari NCR inspeksi QC) **tidak ikut direkap**.

---

## 7. Tampilan per Menu

Path mengikuti data menu di `seeder/menuSeeder.js`.

| Pengguna | Menu | Data yang diambil |
|---|---|---|
| QA, antrean NCR | `/qc/qms/ncr` | `GET /ncr?status=menunggu validasi qa&page=1&limit=10` |
| QA, antrean CAPA | `/qc/qms/capa` | `GET /capa?status=menunggu verifikasi qa&page=1&limit=10` |
| MR, antrean NCR | `/mr/qms/ncr` | `GET /ncr?status=menunggu validasi mr&page=1&limit=10` |
| MR, antrean CAPA | `/mr/qms/capa` | `GET /capa?status=menunggu verifikasi mr&page=1&limit=10` |
| Divisi, CAPA masuk | sesuai menu divisi | `GET /capa?divisi_bawahan=true&bagian_tiket=incoming&page=1&limit=10` |
| Laporan NCR | `/qc/report/ncr`, `/mr/report/ncr`, `/hr/report/ncr`, `/maintenance/report/ncr` | `GET /ncr?bagian_tiket=history&page=1&limit=10` |
| Laporan CAPA | `/qc/report/capa`, `/mr/report/capa`, `/hr/report/capa`, `/maintenance/report/capa` | `GET /capa?bagian_tiket=history&page=1&limit=10` |

Saran kolom tabel NCR: `no_ncr`, `tipe_ncr`, `kategori_laporan`, `tanggal`, `no_jo`, `nama_produk`, `nama_pelapor`, `status`.

Saran kolom tabel CAPA: `no_capa`, `divisi` (fallback `department` untuk tiket lama), `kategori_laporan`, `tanggal_lapor`, `no_jo`, `nama_produk`, `status`.

Tiket lama bisa memiliki `no_ncr`, `no_capa`, `tipe_ncr`, `id_ncr`, `id_jo`, dan `id_io` bernilai `null`. Tampilkan sebagai `-`.

---

## 8. Master Data

Agar alur otomatis berjalan, isi field berikut pada **Master Kode Produksi** (`/master/produksi/kodeProduksi`).

| Field | Keterangan | Jika kosong |
|---|---|---|
| `proses_produksi`, `kode`, `id_tahapan_produksi` | Wajib saat create | Ditolak |
| `deskripsi` | Nama kendala di tiket dan teks NCR | Teks NCR tidak lengkap |
| `id_kategori_kendala` | Nama kategori yang mengandung kata "mesin" menjadi tiket Maintenance, selain itu Kendala LKH | Tiket tidak dibuat |
| `id_kriteria_frekuensi_produksi` | Batas jumlah tiket per bulan | Batas menjadi 999 |
| `id_kriteria_waktu_produksi` | Batas waktu dalam **menit** | Batas menjadi 999 menit |
| `id_kriteria_qty_produksi` | Batas persentase defect untuk NCR `qty`. `value` dalam persen, 1 berarti 1% | NCR `qty` tidak dibuat untuk kode itu |
| `target_divisi` | Daftar ID divisi (`ms_divisi`), contoh `[11, 24]`. Kirim array, bukan string. Kirim `[]` untuk mengosongkan | Tiket tanpa tujuan, NCR tidak menghasilkan CAPA |

`target_department` (ID department) sudah tidak dipakai dan tidak bisa diubah lagi lewat API. Isinya dibiarkan sebagai referensi saat mengisi ulang `target_divisi`.

Kriteria `_qc` dan `_mtc` belum dipakai oleh alur ini.

Pilihan kriteria berasal dari **Master Kriteria Kendala** (`/master/produksi/kriteriaKendala`). Backend tidak mengecek kecocokan tipe dan bagian kriteria, jadi form sebaiknya memfilter pilihan sesuai `tipe`.

Untuk tipe `qty`, backend membaca kriteria saat inspeksi selesai, mencocokkan kode dan tahapan inspeksinya, lalu menyimpan nilainya ke `persen_kriteria`. `criteria_percent` yang dikirim frontend tidak lagi memengaruhi NCR. Endpoint `GET /master/produksi/wasteAllKendalaFormating` mengembalikan nilai dari master, atau `null` jika kode belum punya kriteria.

---

## 9. Prasyarat Database

Jalankan migration (`npm run migrate`), termasuk `20261214090000-add-divisi-tujuan-ke-tiket-mtc-kendala-ncr-capa` untuk kolom divisi.

Kolom baru berikut harus ada sebelum versi ini berjalan:

```sql
ALTER TABLE ncr_tiket
  ADD COLUMN tipe_ncr VARCHAR(255) NULL,
  ADD COLUMN melebihi_batas TINYINT(1) NULL DEFAULT 0,
  ADD COLUMN id_jo INT NULL,
  ADD COLUMN id_io INT NULL;

ALTER TABLE capa_tiket
  ADD COLUMN id_jo INT NULL,
  ADD COLUMN id_io INT NULL;

ALTER TABLE capa_tiket
  ADD COLUMN id_ncr INT NULL,
  ADD CONSTRAINT fk_capa_tiket_ncr FOREIGN KEY (id_ncr)
    REFERENCES ncr_tiket(id) ON DELETE SET NULL ON UPDATE CASCADE;
```

Batas waktu perlu bisa menyimpan desimal:

```sql
ALTER TABLE ticket MODIFY maksimal_waktu_pengerjaan DOUBLE NULL DEFAULT 99999;
ALTER TABLE kendala_lkh MODIFY maksimal_waktu_pengerjaan DOUBLE NULL;
```

Data master lama yang hanya terisi kriteria `_mtc` perlu disalin ke `_produksi`:

```sql
UPDATE ms_kode_produksi
SET id_kriteria_frekuensi_produksi = COALESCE(id_kriteria_frekuensi_produksi, id_kriteria_frekuensi_mtc),
    id_kriteria_waktu_produksi = COALESCE(id_kriteria_waktu_produksi, id_kriteria_waktu_mtc);
```

---

## 10. Contoh Skenario

**Tipe `qty`, lewat validasi**

1. Inspeksi Pond selesai dengan defect melewati `persen_kriteria`, untuk dua department (inspeksi QC masih memakai department).
   - NCR `NCR-0001/CBL/1126`, `tipe_ncr: qty`, status `menunggu validasi qa`.
2. QA memvalidasi `sesuai` → `menunggu validasi mr`.
3. MR memvalidasi `sesuai` → `di teruskan ke capa`.
   - Terbentuk `CAPA-0001/CBL/1126` dan `CAPA-0002/CBL/1126`, masing-masing dengan `id_ncr` yang sama.
4. Tiap department submit → `menunggu verifikasi qa`.
5. QA `sesuai` lalu MR `sesuai` → `di teruskan`, tiket masuk history.

**Tipe `frekuensi`, CAPA setelah batas terlewati**

1. Kode kendala punya batas 3 tiket per bulan.
2. Tiket ke-1 sampai ke-3 divalidasi QC.
   - Masing-masing membuat NCR `tipe_ncr: frekuensi` dengan status `menunggu validasi qa`.
   - Setelah QA dan MR memvalidasi `sesuai`, status menjadi `selesai`, tanpa CAPA.
3. Tiket ke-4 divalidasi QC.
   - NCR terbentuk dengan status `menunggu validasi qa` dan `melebihi_batas: true`.
   - Setelah QA dan MR memvalidasi `sesuai`, status menjadi `di teruskan ke capa` dan CAPA terbentuk untuk tiap divisi.
   - Jika ditolak QA atau MR, CAPA tidak terbentuk.
4. Tiket ke-5 divalidasi QC → NCR baru terbentuk dan melewati alur yang sama.
5. Bulan berikutnya hitungan mulai lagi dari awal.
