# Frontend: Pergantian Sparepart di Tiket Maintenance & Histori Pergantian

Dokumen ini untuk tim frontend **maintenance (MTC)** dan **QC**. Isinya:

1. Perbaikan alur ganti / service sparepart di **analisis tiket** dan **verifikasi QC** (OS2).
2. Endpoint baru **histori pergantian sparepart**.

Terkait: [frontend-umur-sparepart-dari-lkh.md](frontend-umur-sparepart-dari-lkh.md) membahas pengurangan umur sparepart dari LKH.

---

## 1. Alur Pergantian Sparepart

```text
OS2 (tiket MTC biasa) – 2 tahap
 1. Teknisi analisis tiket       PUT /ticket/analisis/:id
    └─ sparepart dicatat (status "incoming"), BELUM diterapkan
 2. QC verifikasi                PUT /ticket/verifikasiQc/:id
    └─ diterapkan:
       - ganti   → umur sparepart di-reset penuh (umur stok × % grade), stok −1
       - service → sparepart jadi jenis "service", stok −1
       - status  → "done"
    QC reject                    PUT /ticket/rejectQc/:id
    └─ sparepart TIDAK diganti, status tetap "incoming"

OS3 – 1 tahap
 Teknisi analisis tiket OS3      PUT /ticketOs3/analisis/:id
 └─ langsung diterapkan (status "done"), selalu dianggap "ganti"
```

Setelah sparepart diganti, `sisa_umur` kembali penuh, lalu berkurang lagi dari hasil LKH.

---

## 2. Perubahan di Analisis Tiket (OS2)

`PUT /ticket/analisis/:id`: bentuk body **tidak berubah**.

```json
{
  "id_proses": 1398,
  "kode_analisis_mtc": "...",
  "nama_analisis_mtc": "...",
  "jenis_analisis_mtc": "...",
  "skor_mtc": 80,
  "cara_perbaikan": "...",
  "nama_mesin": "R700",
  "masalah_sparepart": [
    { "id_ms_sparepart": 120, "id_stok": 45 }
  ],
  "masalah_service": [
    { "id_ms_sparepart": 121, "id_stok": 46 }
  ]
}
```

| Field | Isi |
|---|---|
| `masalah_sparepart` | Sparepart yang **diganti**. `id_ms_sparepart` = sparepart terpasang di mesin, `id_stok` = sparepart pengganti dari stok |
| `masalah_service` | Sparepart yang **di-service**. Field-nya sama |

Yang berubah:

| Sebelum | Sekarang |
|---|---|
| Analisis yang menyertakan sparepart **selalu gagal** (error `Incorrect datetime value`) | **Berhasil** dan sparepart tercatat |
| Data sparepart service diambil dari `masalah_sparepart`, jadi bisa salah | Diambil dari `masalah_service` sesuai isian |
| `masalah_service` wajib dikirim. Kalau tidak dikirim, analisis error | Opsional. Boleh tidak dikirim atau dikirim `[]` |
| Analisis yang **hanya** berisi service (tanpa `masalah_sparepart`) mengabaikan service | Service tetap tercatat |

Kalau tidak ada sparepart yang diganti atau di-service, kirim `masalah_sparepart: []` (atau tidak dikirim) dan `masalah_service: []` (atau tidak dikirim).

### Error baru

Response `400`:

| `msg` | Kapan |
|---|---|
| `stok sparepart <id> tidak ditemukan` | `id_stok` tidak ada di stok sparepart |
| `master sparepart <id> tidak ditemukan` | `id_ms_sparepart` tidak ada di master sparepart |

Kalau error, **seluruh analisis batal**. Data tiket dan proses tidak berubah, jadi user bisa memperbaiki pilihan lalu submit ulang.

---

## 3. Perubahan di Verifikasi & Reject QC (OS2)

`PUT /ticket/verifikasiQc/:id` dan `PUT /ticket/rejectQc/:id`: body **tidak berubah**.

| Perubahan | Dampak ke frontend |
|---|---|
| Kedua endpoint sekarang **wajib login** | Kirim cookie login (`access_token`) seperti endpoint lain, misalnya request dengan `withCredentials: true`. Tanpa login, response `500` `pliss login`. Token tidak valid, response `403` |
| Verifikasi hanya menerapkan sparepart yang masih `incoming` | Kalau verifikasi terkirim dua kali (double klik / retry), stok **tidak** berkurang dua kali. Tetap disarankan menonaktifkan tombol saat request berjalan |
| Semua langkah verifikasi dalam satu transaksi | Kalau gagal, tidak ada yang tersimpan (stok, sparepart, status tiket). Tampilkan `msg` dan user bisa coba lagi |

Error baru di verifikasi QC (response `400`):

| `msg` | Kapan |
|---|---|
| `stok sparepart <id> tidak ditemukan` | Stok yang dipilih saat analisis sudah dihapus |

---

## 4. Histori Pergantian Sparepart

`GET /mtc/sparepart/historiPergantian` (wajib login)

Riwayat sparepart yang diganti atau di-service dari tiket maintenance (OS2 dan OS3). Diurutkan dari **tanggal ganti terbaru**.

### 4.1 Query parameter

Semua opsional.

| Parameter | Keterangan |
|---|---|
| `page` | Halaman, default `1` |
| `limit` | Jumlah per halaman, default `20`, maksimal `200` |
| `id_ms_sparepart` | Histori satu sparepart terpasang (master sparepart) |
| `id_mesin` | Histori semua sparepart di satu mesin maintenance (`id` dari `GET /master/mesin`) |
| `id_tiket` | Sparepart dari satu tiket OS2 |
| `id_tiket_os3` | Sparepart dari satu tiket OS3 |
| `tipe_perbaikan` | `ganti` atau `service` |
| `status` | `incoming` = sudah dianalisis, **menunggu verifikasi QC**. `done` = sudah diterapkan |
| `sumber` | `os2` atau `os3` |
| `search` | Cari nama sparepart lama atau baru (sebagian) |
| `start_date`, `end_date` | Rentang tanggal ganti (`YYYY-MM-DD`). Keduanya harus diisi |

Contoh:

```text
GET /mtc/sparepart/historiPergantian?id_mesin=2&start_date=2026-01-01&end_date=2026-12-31&page=1&limit=20
```

### 4.2 Response

```json
{
  "succes": true,
  "status_code": 200,
  "data": [
    {
      "id": 20,
      "id_tiket": 1276,
      "id_tiket_os3": null,
      "id_proses": 1398,
      "id_proses_os3": null,
      "id_ms_sparepart": 120,
      "id_stok_sparepart": 45,
      "nama_sparepart_sebelumnya": "SENSOR APPROX MEJA DELIVERY",
      "lokasi_sparepart_sebelumnya": "Meja delivery",
      "grade_sparepart_sebelumnya": "B",
      "nama_sparepart_baru": "SENSOR APPROX MEJA DELIVERY",
      "lokasi_sparepart_baru": "Rak A-3",
      "grade_sparepart_baru": "A",
      "tgl_ganti": "2025-04-14T00:44:35.000Z",
      "tipe_perbaikan": "ganti",
      "status": "done",
      "use_qty": 1,
      "sumber": "os2",
      "master_sparepart": {
        "id": 120,
        "kode": "SP-0120",
        "nama_sparepart": "SENSOR APPROX MEJA DELIVERY",
        "posisi_part": "Meja delivery",
        "id_mesin": 2,
        "jenis_part": "ganti",
        "actual_umur": 800000,
        "sisa_umur": 650000,
        "mesin": { "id": 2, "nama_mesin": "R700", "kode_mesin": "dfger548746" }
      },
      "stok_sparepart": {
        "id": 45,
        "kode": "SP-0120",
        "nama_sparepart": "SENSOR APPROX MEJA DELIVERY",
        "grade": "A",
        "umur_sparepart": 800000,
        "stok": 3
      },
      "problem_sparepart": {
        "id": 1276,
        "kode_ticket": "0023/MR/APRIL/2025",
        "no_jo": "JO-2504-0012",
        "mesin": "R700",
        "operator": "Budi",
        "nama_kendala": "Sensor tidak membaca",
        "kode_lkh": "K12",
        "bagian_mesin": "Delivery",
        "createdAt": "2025-04-11T07:00:00.000Z"
      },
      "problem_sparepart_os3": null,
      "proses_mtc": {
        "id": 1398,
        "status_qc": "approved",
        "waktu_selesai": "2025-04-14T02:00:00.000Z",
        "user_eksekutor": { "id": 31, "nama": "Dwirah susetyo" },
        "user_qc": { "id": 40, "nama": "Sari" }
      },
      "proses_mtc_os3": null
    }
  ],
  "total_data": 6,
  "total_page": 1
}
```

| Field | Keterangan |
|---|---|
| `*_sebelumnya` | Sparepart lama yang dilepas (nama, lokasi, grade) |
| `*_baru` | Sparepart pengganti dari stok |
| `tipe_perbaikan` | `ganti` atau `service`. Data lama yang kosong dikirim sebagai `ganti` |
| `status` | `incoming` = menunggu verifikasi QC (belum diterapkan), `done` = sudah diterapkan |
| `sumber` | `os2` atau `os3` |
| `master_sparepart` | Sparepart terpasang **saat ini**, termasuk `sisa_umur` sekarang (bukan saat diganti) |
| `stok_sparepart` | Stok yang dipakai sebagai pengganti |
| `problem_sparepart` | Tiket OS2. `null` untuk OS3 |
| `problem_sparepart_os3` | Tiket OS3. `null` untuk OS2 |
| `proses_mtc` / `proses_mtc_os3` | Proses perbaikan: eksekutor (teknisi), QC, dan status QC (khusus OS2) |

### 4.3 Saran tampilan

```text
Histori Pergantian Sparepart
Filter: [Mesin ▾] [Sparepart ▾] [Tipe: Semua ▾] [Status: Semua ▾] [Periode] [Cari sparepart]

┌──────────────┬───────┬──────────────────────┬────────────────────────┬────────┬──────────────────┬─────────┬──────────┐
│ Tgl Ganti    │ Mesin │ Sparepart            │ Lama → Baru (grade)    │ Tipe   │ Tiket            │ Teknisi │ Status   │
├──────────────┼───────┼──────────────────────┼────────────────────────┼────────┼──────────────────┼─────────┼──────────┤
│ 14-04-2025   │ R700  │ SENSOR APPROX MEJA.. │ B → A                  │ Ganti  │ 0023/MR/APRIL/25 │ Dwirah  │ Selesai  │
│ 10-12-2026   │ GTO   │ BEARING ROLL 2       │ C → A                  │ Service│ 0101/MR/DES/26   │ Andi    │ Menunggu QC │
└──────────────┴───────┴──────────────────────┴────────────────────────┴────────┴──────────────────┴─────────┴──────────┘
```

- `status = incoming`: tampilkan badge **"Menunggu QC"**, karena sparepart belum benar-benar diganti di sistem.
- Mesin: `master_sparepart.mesin.nama_mesin`.
- Tiket: `problem_sparepart.kode_ticket` (OS2) atau `problem_sparepart_os3.kode_ticket` (OS3).
- Teknisi: `proses_mtc.user_eksekutor.nama` atau `proses_mtc_os3.user_eksekutor.nama`.

Tempat yang cocok:

- **halaman detail sparepart**: tab "Riwayat Pergantian", panggil dengan `id_ms_sparepart`;
- **halaman mesin**: semua pergantian di mesin itu, panggil dengan `id_mesin`;
- **detail tiket MTC**: sparepart yang diganti di tiket itu, panggil dengan `id_tiket` / `id_tiket_os3`.

Endpoint lama `GET /masalahSparepart` dan `GET /masalahSparepartByTicket/:id` tetap ada dan tidak berubah, tetapi tidak menyertakan data sparepart, mesin, tiket, atau teknisi.

### 4.4 Error

| Status | `msg` | Kapan |
|---|---|---|
| `500` | `pliss login` | Belum login (tidak ada cookie `access_token`) |
| `403` | `Access token invalid.` (field `message`) | Token login tidak valid / kedaluwarsa |
| `500` | pesan error server | Kesalahan server |

---

## 5. Checklist Perubahan Frontend

- [ ] Analisis tiket: `masalah_service` dikirim dengan field yang sama (`id_ms_sparepart`, `id_stok`). Boleh kosong atau tidak dikirim
- [ ] Analisis tiket: tampilkan error `stok sparepart ... tidak ditemukan` / `master sparepart ... tidak ditemukan`
- [ ] Verifikasi & reject QC: pastikan cookie login ikut terkirim
- [ ] Nonaktifkan tombol verifikasi QC selama request berjalan
- [ ] Halaman / tab **Histori Pergantian Sparepart** dari `GET /mtc/sparepart/historiPergantian`, dengan filter dan pagination
- [ ] Badge **"Menunggu QC"** untuk `status = incoming`
- [ ] Tes alur lengkap setelah backend deploy: analisis tiket dengan sparepart → verifikasi QC → cek `sisa_umur` sparepart kembali penuh dan muncul di histori
