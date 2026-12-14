# Frontend: Pengajuan Payroll Bulanan per Tipe Karyawan

Dokumen ini untuk tim frontend. Pengajuan payroll bulanan sekarang mengikuti pola payroll mingguan ([frontend-payroll-mingguan-per-tipe.md](frontend-payroll-mingguan-per-tipe.md)): **satu pengajuan = satu periode untuk satu `tipe_karyawan`**.

Bedanya dengan mingguan: **tidak ada pilihan `tipe_penggajian`**. Payroll bulanan selalu untuk karyawan `bulanan`.

Alur submit, approve, dan bayar **tidak berubah**. Yang berubah: pilih tipe karyawan, cek periode, hitung payroll, dan simpan pengajuan.

---

## 1. Konsep

### 1.1 Tipe karyawan

Setiap pengajuan memilih **satu** `tipe_karyawan`: `staff` atau `produksi`, dikirim persis seperti itu (huruf kecil). Nilai lain ditolak dengan `400`.

### 1.2 Aturan bentrok periode

Sebuah pengajuan **bentrok** dengan pengajuan lain kalau:

1. tanggalnya beririsan (`periode_dari` ≤ `periode_sampai` yang lain, dan sebaliknya), **dan**
2. `tipe_karyawan`-nya sama.

Contoh, sudah ada pengajuan **1–30 Nov 2026, `staff`**:

| Pengajuan baru | Hasil |
|---|---|
| 1–30 Nov, `staff` | Bentrok |
| 1–30 Nov, `produksi` | Boleh |
| 15 Nov–14 Des, `staff` | Bentrok (tanggal beririsan) |
| 1–31 Des, `staff` | Boleh |

**Data lama** (dibuat sebelum fitur ini) tidak punya tipe. Data itu dianggap mencakup **semua tipe**, jadi bentrok dengan tipe apa pun di tanggal yang beririsan.

### 1.3 Satu karyawan hanya boleh di satu pengajuan per periode

Saat menyimpan, backend juga mengecek setiap karyawan. Kalau karyawan itu sudah ada di pengajuan bulanan lain yang tanggalnya beririsan, pengajuan ditolak. Ini terjadi misalnya kalau karyawan pindah dari `staff` ke `produksi` di tengah periode.

Pengecekan ini **hanya saat simpan** (bagian 3.3), tidak di endpoint cek periode.

---

## 2. Alur Layar

```text
1. User memilih periode (dari, sampai) + tipe_karyawan
2. GET  /hr/payroll/checkBayarBulananPeriode   → kalau bentrok: tampilkan pesan, berhenti
3. GET  /hr/payrollBulananAll                  → tampilkan hasil hitungan untuk direview
4. User boleh isi pengurangan_penambahan / note per karyawan
5. POST /hr/payroll/bayarBulananPeriode        → kirim balik data dari langkah 3
6. Submit / approve / bayar seperti biasa (tidak berubah)
```

Catatan:

- `tipe_karyawan` **wajib dipilih** sebelum langkah 2. Tidak ada pilihan "semua tipe" untuk pengajuan.
- Kalau user mengganti periode atau tipe setelah langkah 3, **ulangi dari langkah 2**. Hasil hitungan lama tidak boleh dikirim dengan tipe baru (ditolak backend, bagian 3.3).
- Daftar pengajuan sebaiknya menampilkan kolom tipe. Data lama bernilai `null`, tampilkan sebagai "Semua tipe".

---

## 3. Endpoint

Format tanggal: `YYYY-MM-DD`.

### 3.1 Cek periode

`GET /hr/payroll/checkBayarBulananPeriode`

| Query | Wajib | Keterangan |
|---|---|---|
| `periode_dari` | Ya | |
| `periode_sampai` | Ya | |
| `tipe_karyawan` | **Ya (baru)** | `staff` / `produksi` |

```text
GET /hr/payroll/checkBayarBulananPeriode?periode_dari=2026-11-01&periode_sampai=2026-11-30&tipe_karyawan=staff
```

Response **tidak bentrok** (`200`) dan **bentrok** (`404`, `data` berisi periode yang bentrok) sama seperti sekarang. Periode di `data` sekarang punya field `tipe_karyawan`.

Response **parameter kurang / salah** (`400`, baru):

```json
{ "msg": "tipe_karyawan wajib diisi" }
```

Pesan lain: `periode_dari dan periode_sampai wajib diisi`, `tipe_karyawan harus salah satu dari: staff, produksi`.

### 3.2 Hitung payroll

`GET /hr/payrollBulananAll`

| Query | Wajib | Keterangan |
|---|---|---|
| `startDate` | Ya | |
| `endDate` | Ya | |
| `tipe_karyawan` | Opsional (baru) | `staff` / `produksi` |

Tanpa `tipe_karyawan`, hasilnya semua karyawan bulanan seperti sekarang. **Untuk pengajuan, selalu kirim `tipe_karyawan`.** Tanpa tipe, hasilnya tidak bisa disimpan (bagian 3.3).

```text
GET /hr/payrollBulananAll?startDate=2026-11-01&endDate=2026-11-30&tipe_karyawan=staff
```

Response sama seperti sekarang, ditambah `tipe_penggajian` (selalu `"bulanan"`) dan `tipe_karyawan` di level atas `data`:

```json
{
  "data": {
    "periode_dari": "2026-11-01",
    "periode_sampai": "2026-11-30",
    "tipe_penggajian": "bulanan",
    "tipe_karyawan": "staff",
    "total": 34414800,
    "detail": [
      {
        "summaryPayroll": {
          "id_karyawan": 44,
          "tipe_penggajian": "bulanan",
          "tipe_karyawan": "staff",
          "...": "..."
        },
        "detailAbsensi": []
      }
    ]
  }
}
```

Kalau `tipe_karyawan` tidak diisi, `data.tipe_karyawan` bernilai `null`. `tipe_karyawan` yang salah dibalas `400`.

### 3.3 Simpan pengajuan

`POST /hr/payroll/bayarBulananPeriode` (perlu login)

Body: objek `data` dari `payrollBulananAll` dikirim sebagai `data_payroll`. Yang **baru wajib** adalah `tipe_karyawan`. Kalau objek dari `payrollBulananAll` dikirim apa adanya, field ini sudah ada.

```json
{
  "data_payroll": {
    "periode_dari": "2026-11-01",
    "periode_sampai": "2026-11-30",
    "tipe_karyawan": "staff",
    "total": 34414800,
    "detail": [
      { "summaryPayroll": { "id_karyawan": 44, "tipe_penggajian": "bulanan", "tipe_karyawan": "staff", "...": "..." } }
    ]
  }
}
```

Response **berhasil** (`200`, sama seperti sekarang):

```json
{ "msg": "pembayaran berhasil" }
```

Response **gagal** (semua `400`, baru). Tidak ada data yang tersimpan, dan pinjaman tidak dipotong.

| Kasus | `msg` | `data` |
|---|---|---|
| Periode kosong | `periode_dari dan periode_sampai wajib diisi` | - |
| `detail` kosong | `detail payroll kosong` | - |
| Tipe kosong / salah | `tipe_karyawan wajib diisi`, atau `tipe_karyawan harus salah satu dari: staff, produksi` | - |
| Ada karyawan di `detail` yang bukan bulanan atau tipenya beda | `Ada karyawan yang tidak sesuai tipe bulanan - staff` | Daftar karyawan (lihat di bawah) |
| Periode bentrok (bagian 1.2) | `Periode sudah ada atau bentrok dengan data lain` | Periode yang bentrok |
| Ada karyawan yang sudah masuk pengajuan lain (bagian 1.3) | `Ada karyawan yang sudah masuk payroll lain di periode yang bentrok` | Daftar payroll karyawan (lihat di bawah) |

`data` untuk **tipe karyawan tidak sesuai**:

```json
[
  { "id_karyawan": 51, "nama_karyawan": "...", "tipe_penggajian": "bulanan", "tipe_karyawan": "produksi" }
]
```

`data` untuk **karyawan sudah masuk pengajuan lain**:

```json
[
  {
    "id_karyawan": 51,
    "id_payroll_periode_bulanan": 7,
    "periode_dari": "2026-11-01T00:00:00.000Z",
    "periode_sampai": "2026-11-30T00:00:00.000Z",
    "karyawan": { "name": "..." }
  }
]
```

Untuk dua kasus ini, tampilkan `msg` beserta daftar nama karyawannya.

### 3.4 Daftar pengajuan

`GET /hr/payroll/bayarBulananPeriode`

| Query | Keterangan |
|---|---|
| `page`, `limit` | Sama seperti sekarang |
| `tipe_karyawan` | Opsional (baru) |

Setiap periode di response sekarang punya field `tipe_karyawan`. Data lama bernilai `null`.

> Filter dengan tipe tertentu **tidak** menampilkan data lama (`null`). Kalau perlu menampilkan semuanya, jangan kirim filter tipe.

---

## 4. Checklist Perubahan Frontend

- [ ] Form pengajuan bulanan: tambah pilihan `tipe_karyawan` (wajib). Tidak ada pilihan `tipe_penggajian`.
- [ ] `checkBayarBulananPeriode`: kirim `tipe_karyawan`, dan tangani `400`
- [ ] `payrollBulananAll`: kirim `tipe_karyawan`
- [ ] Ganti periode atau tipe → reset hasil hitungan, ulangi cek + hitung
- [ ] `POST bayarBulananPeriode`: pastikan `data_payroll.tipe_karyawan` ikut terkirim
- [ ] Tangani error `400` saat simpan, termasuk menampilkan daftar karyawan di `data`
- [ ] Daftar dan detail pengajuan: tampilkan kolom tipe (`null` → "Semua tipe"), tambah filter tipe kalau perlu

---

## 5. Prasyarat Database

Jalankan migration `20261214100000-add-tipe-karyawan-ke-payroll-bulanan-periode` (`npm run migrate`). Migration ini menambah kolom `tipe_karyawan` di `payroll_bulanan_periode`. Tanpa migration, endpoint di bagian 3 error `Unknown column 'tipe_karyawan'`.
