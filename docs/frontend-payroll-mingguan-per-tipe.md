# Frontend: Pengajuan Payroll Mingguan per Tipe

Dokumen ini untuk tim frontend. Isinya perubahan di pengajuan payroll mingguan: sekarang **satu pengajuan = satu periode untuk satu kombinasi `tipe_penggajian` + `tipe_karyawan`**, bukan lagi semua karyawan sekaligus.

Alur submit, approve, reject, dan bayar **tidak berubah**. Yang berubah hanya: pilih tipe, cek periode, hitung payroll, dan simpan pengajuan.

---

## 1. Konsep

### 1.1 Kombinasi tipe

Setiap pengajuan memilih **satu** dari 4 kombinasi berikut:

| `tipe_penggajian` | `tipe_karyawan` |
|---|---|
| `mingguan` | `produksi` |
| `mingguan` | `staff` |
| `bulanan` | `produksi` |
| `bulanan` | `staff` |

Nilai dikirim persis seperti di tabel (huruf kecil). Nilai lain ditolak dengan `400`.

> Karyawan bulanan ikut payroll mingguan untuk komponen mingguan mereka (uang hadir, tunjangan kopi, lembur). Gaji pokok bulanan tetap lewat payroll bulanan.

### 1.2 Aturan bentrok periode

Sebuah pengajuan **bentrok** dengan pengajuan lain kalau:

1. tanggalnya beririsan (`periode_dari` ≤ `periode_sampai` yang lain, dan sebaliknya), **dan**
2. tipenya sama (`tipe_penggajian` dan `tipe_karyawan` sama).

Contoh, sudah ada pengajuan **13–19 Nov 2026, `mingguan` + `produksi`**:

| Pengajuan baru | Hasil |
|---|---|
| 13–19 Nov, `mingguan` + `produksi` | Bentrok |
| 13–19 Nov, `mingguan` + `staff` | Boleh |
| 13–19 Nov, `bulanan` + `produksi` | Boleh |
| 16–22 Nov, `mingguan` + `produksi` | Bentrok (tanggal beririsan) |
| 20–26 Nov, `mingguan` + `produksi` | Boleh |

**Data lama** (dibuat sebelum fitur ini) tidak punya tipe. Data itu dianggap mencakup **semua tipe**, jadi bentrok dengan tipe apa pun di tanggal yang beririsan.

Periode berstatus `rejected` **masih dihitung bentrok** (sama seperti sekarang).

### 1.3 Satu karyawan hanya boleh di satu pengajuan per periode

Saat menyimpan, backend juga mengecek setiap karyawan. Kalau karyawan itu sudah ada di pengajuan lain yang tanggalnya beririsan, pengajuan ditolak. Ini terjadi misalnya kalau karyawan pindah dari `staff` ke `produksi` di tengah minggu, sehingga dia sudah masuk pengajuan `staff` dan muncul lagi di hitungan `produksi`.

Pengecekan ini **hanya saat simpan** (bagian 3.3), tidak di endpoint cek periode.

---

## 2. Alur Layar

```text
1. User memilih periode (dari, sampai) + tipe_penggajian + tipe_karyawan
2. GET  /hr/payroll/checkBayarMingguanPeriode   → kalau bentrok: tampilkan pesan, berhenti
3. GET  /hr/payrollAll                          → tampilkan hasil hitungan untuk direview
4. User boleh isi pengurangan_penambahan / note per karyawan
5. POST /hr/payroll/bayarMingguanPeriode        → kirim balik data dari langkah 3
6. Submit / approve / reject / bayar seperti biasa (tidak berubah)
```

Catatan:

- Tipe **wajib dipilih** sebelum langkah 2. Tidak ada lagi pilihan "semua tipe" untuk pengajuan.
- Kalau user mengganti periode atau tipe setelah langkah 3, **ulangi dari langkah 2**. Data hasil hitungan lama tidak boleh dikirim dengan tipe yang baru (ditolak backend, bagian 3.3).
- Daftar pengajuan sebaiknya menampilkan kolom tipe. Data lama tampil dengan tipe kosong (`null`), tampilkan sebagai "Semua tipe".

---

## 3. Endpoint

Format tanggal: `YYYY-MM-DD`.

### 3.1 Cek periode

`GET /hr/payroll/checkBayarMingguanPeriode`

| Query | Wajib | Keterangan |
|---|---|---|
| `periode_dari` | Ya | |
| `periode_sampai` | Ya | |
| `tipe_penggajian` | **Ya (baru)** | `mingguan` / `bulanan` |
| `tipe_karyawan` | **Ya (baru)** | `produksi` / `staff` |

Contoh:

```text
GET /hr/payroll/checkBayarMingguanPeriode?periode_dari=2026-11-13&periode_sampai=2026-11-19&tipe_penggajian=mingguan&tipe_karyawan=produksi
```

Response **tidak bentrok** (`200`, sama seperti sekarang):

```json
{
  "status_code": 200,
  "success": true,
  "data": null,
  "msg": "Periode belum ada atau tidak bentrok dengan data lain"
}
```

Response **bentrok** (`404`, sama seperti sekarang). `data` berisi periode yang bentrok:

```json
{
  "status_code": 404,
  "success": false,
  "data": {
    "id": 21,
    "periode_dari": "2026-11-13T00:00:00.000Z",
    "periode_sampai": "2026-11-19T00:00:00.000Z",
    "tipe_penggajian": "mingguan",
    "tipe_karyawan": "produksi",
    "status": "draft",
    "...": "..."
  },
  "msg": "Periode sudah ada atau bentrok dengan data lain"
}
```

Response **parameter kurang / salah** (`400`, baru):

```json
{ "msg": "tipe_penggajian dan tipe_karyawan wajib diisi" }
```

### 3.2 Hitung payroll

`GET /hr/payrollAll`

| Query | Wajib | Keterangan |
|---|---|---|
| `startDate` | Ya | |
| `endDate` | Ya | |
| `tipe_penggajian` | Opsional (baru) | Filter karyawan |
| `tipe_karyawan` | Opsional (baru) | Filter karyawan |

Tanpa filter tipe, hasilnya semua karyawan seperti sekarang. **Untuk pengajuan, selalu kirim kedua tipe.** Tanpa tipe, hasilnya tidak bisa disimpan (bagian 3.3).

Contoh:

```text
GET /hr/payrollAll?startDate=2026-11-13&endDate=2026-11-19&tipe_penggajian=mingguan&tipe_karyawan=produksi
```

Response: sama seperti sekarang, ditambah `tipe_penggajian` dan `tipe_karyawan` di level atas `data`:

```json
{
  "data": {
    "periode_dari": "2026-11-13",
    "periode_sampai": "2026-11-19",
    "tipe_penggajian": "mingguan",
    "tipe_karyawan": "produksi",
    "total": 48250000,
    "detail": [
      {
        "summaryPayroll": {
          "nama_karyawan": "...",
          "id_karyawan": 44,
          "tipe_penggajian": "mingguan",
          "tipe_karyawan": "produksi",
          "rincian": [],
          "upahHarianSakit": [],
          "potongan": [],
          "potonganPinjaman": null,
          "total_potongan": 0,
          "total": 0,
          "sub_total": 0,
          "pengurangan_penambahan": 0,
          "note_pengurangan_penambahan": null,
          "...": "..."
        },
        "detailAbsensi": []
      }
    ]
  }
}
```

Kalau tipe tidak diisi, `data.tipe_penggajian` dan `data.tipe_karyawan` bernilai `null`.

Response **tipe salah** (`400`, baru):

```json
{ "msg": "tipe_karyawan harus salah satu dari: staff, produksi" }
```

### 3.3 Simpan pengajuan

`POST /hr/payroll/bayarMingguanPeriode` (perlu login)

Body: objek `data` dari `payrollAll` dikirim sebagai `data_payroll`. Yang **baru wajib** adalah `tipe_penggajian` dan `tipe_karyawan`. Kalau objek dari `payrollAll` dikirim apa adanya, kedua field ini sudah ada.

```json
{
  "data_payroll": {
    "periode_dari": "2026-11-13",
    "periode_sampai": "2026-11-19",
    "tipe_penggajian": "mingguan",
    "tipe_karyawan": "produksi",
    "total": 48250000,
    "detail": [
      { "summaryPayroll": { "id_karyawan": 44, "tipe_penggajian": "mingguan", "tipe_karyawan": "produksi", "...": "..." } }
    ]
  }
}
```

`detailAbsensi` boleh tidak dikirim, karena backend hanya memakai `summaryPayroll`.

Response **berhasil** (`200`, sama seperti sekarang):

```json
{ "msg": "pembayaran berhasil" }
```

Response **gagal** (semua `400`, baru). Tidak ada data yang tersimpan, dan pinjaman tidak dipotong.

| Kasus | `msg` | `data` |
|---|---|---|
| Periode kosong | `periode_dari dan periode_sampai wajib diisi` | - |
| `detail` kosong | `detail payroll kosong` | - |
| Tipe kosong / salah | `tipe_penggajian dan tipe_karyawan wajib diisi`, atau `... harus salah satu dari: ...` | - |
| Ada karyawan di `detail` yang tipenya beda dengan tipe pengajuan | `Ada karyawan yang tidak sesuai tipe mingguan - produksi` | Daftar karyawan (lihat di bawah) |
| Periode bentrok (bagian 1.2) | `Periode sudah ada atau bentrok dengan data lain` | Periode yang bentrok |
| Ada karyawan yang sudah masuk pengajuan lain (bagian 1.3) | `Ada karyawan yang sudah masuk payroll lain di periode yang bentrok` | Daftar payroll karyawan (lihat di bawah) |

`data` untuk **tipe karyawan tidak sesuai**:

```json
[
  { "id_karyawan": 51, "nama_karyawan": "...", "tipe_penggajian": "mingguan", "tipe_karyawan": "staff" }
]
```

`data` untuk **karyawan sudah masuk pengajuan lain**:

```json
[
  {
    "id_karyawan": 51,
    "id_payroll_periode": 22,
    "periode_dari": "2026-11-13T00:00:00.000Z",
    "periode_sampai": "2026-11-19T00:00:00.000Z",
    "karyawan": { "name": "..." }
  }
]
```

Untuk dua kasus ini, tampilkan `msg` beserta daftar nama karyawannya. Pengecekan karyawan sudah masuk pengajuan lain dijalankan setelah pengecekan periode bentrok, jadi kasus ini biasanya karena karyawan pindah tipe. User perlu menghubungi HR untuk menentukan karyawan itu masuk pengajuan yang mana.

### 3.4 Daftar pengajuan

`GET /hr/payroll/bayarMingguanPeriode`

| Query | Keterangan |
|---|---|
| `page`, `limit` | Sama seperti sekarang |
| `tipe_penggajian` | Opsional (baru) |
| `tipe_karyawan` | Opsional (baru) |

Setiap periode di response sekarang punya field `tipe_penggajian` dan `tipe_karyawan`. Data lama bernilai `null`.

> Filter dengan tipe tertentu **tidak** menampilkan data lama (`null`). Kalau perlu menampilkan semuanya, jangan kirim filter tipe.

---

## 4. Checklist Perubahan Frontend

- [ ] Form pengajuan: tambah pilihan `tipe_penggajian` dan `tipe_karyawan` (wajib)
- [ ] `checkBayarMingguanPeriode`: kirim kedua tipe, dan tangani `400`
- [ ] `payrollAll`: kirim kedua tipe
- [ ] Ganti periode atau tipe → reset hasil hitungan, ulangi cek + hitung
- [ ] `POST bayarMingguanPeriode`: pastikan `data_payroll.tipe_penggajian` dan `data_payroll.tipe_karyawan` ikut terkirim
- [ ] Tangani error `400` saat simpan, termasuk menampilkan daftar karyawan di `data`
- [ ] Daftar dan detail pengajuan: tampilkan kolom tipe (`null` → "Semua tipe"), tambah filter tipe kalau perlu
