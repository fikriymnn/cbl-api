# Frontend: Log Perubahan Absen Checkin / Checkout

Dokumen ini untuk tim frontend. Isinya perubahan di fitur tambah, ubah, dan hapus data checkin/checkout karyawan (`/hr/absensiInOut`):

- setiap tambah, ubah, dan hapus **wajib disertai catatan (`note`)**;
- setiap action **dicatat di log**: siapa yang melakukan, catatannya, data mana yang diubah, jenis action-nya, dan kapan;
- ada **endpoint baru untuk melihat log**.

Data log disimpan di tabel terpisah (`checkinout_log`). Data absen dan endpoint `GET /hr/absensiInOut` tidak berubah.

---

## 1. Ringkasan Perubahan

| Endpoint | Sebelum | Sesudah |
|---|---|---|
| `GET /hr/absensiInOut` | - | **Tidak berubah** |
| `POST /hr/absensiInOut` (tambah) | Tanpa login | **Wajib login**, **wajib `note`** |
| `PUT /hr/absensiInOut` (ubah) | Tanpa login. Tetap "success" walaupun datanya tidak ada | **Wajib login**, **wajib `note`**, `404` kalau data tidak ditemukan |
| `DELETE /hr/absensiInOut` (hapus) | Tanpa login. Tetap "success" walaupun datanya tidak ada | **Wajib login**, **wajib `note`**, `404` kalau data tidak ditemukan atau sudah dihapus |
| `GET /hr/absensiInOut/log` | - | **Baru**, wajib login |

"Wajib login" berarti request harus membawa cookie `access_token`, sama seperti endpoint lain yang sudah memakai login.

---

## 2. Alur Layar

### 2.1 Tambah, ubah, hapus

Setiap tombol **Tambah**, **Simpan perubahan**, dan **Hapus** membuka input **Catatan** (wajib), misalnya di modal konfirmasi.

```text
1. User mengisi form (tambah / ubah), atau klik hapus
2. Tampilkan modal: "Catatan" (textarea, wajib) + tombol konfirmasi
3. Tombol konfirmasi nonaktif selama catatan masih kosong / hanya spasi
4. Kirim request dengan field note
5. Berhasil → tutup modal, muat ulang data absen
   Gagal   → tampilkan msg dari backend, modal tetap terbuka
```

Contoh catatan: *"Lupa absen pulang, konfirmasi dari atasan"*, *"Salah input jam masuk"*, *"Data ganda dari mesin"*.

### 2.2 Riwayat perubahan

Tambahkan halaman atau tab **Riwayat perubahan absen**. Isinya tabel log dari `GET /hr/absensiInOut/log` (bagian 3.4), dengan filter karyawan, action, dan rentang tanggal action.

Kolom yang disarankan:

| Kolom | Sumber field |
|---|---|
| Waktu action | `createdAt` |
| User | `nama_user` (atau `user.nama`) |
| Action | `action` → `add` = Tambah, `update` = Ubah, `delete` = Hapus |
| Karyawan | `karyawan.name` |
| Data lama | `checktime_lama` + `checktype_lama` |
| Data baru | `checktime_baru` + `checktype_baru` |
| Catatan | `note` |

Bisa juga dibuka dari baris absen tertentu: panggil log dengan `id_karyawan` karyawan itu.

---

## 3. Endpoint

### 3.0 Format data

| Field | Format |
|---|---|
| `date` | `YYYY-MM-DD` |
| `jam` | `HH:mm:ss` (atau `HH:mm`), **jam WIB** |
| `type_check` / `checktype` | `"0"` = Masuk, `"1"` = Keluar |
| `checktime` (untuk ubah / hapus) | Nilai `checkTime` **persis** dari `GET /hr/absensiInOut`, jangan diubah formatnya |

> **Penting soal jam.** Jam absen disimpan "apa adanya" sebagai jam WIB, tapi ditulis dengan akhiran `Z`. Contohnya `2026-11-27T08:00:00.000Z` artinya **08:00 WIB**, bukan 15:00 WIB. Ini berlaku untuk `checkTime`, `checktime_lama`, dan `checktime_baru`. Tampilkan memakai jam UTC (`getUTCHours()`, atau `dayjs.utc(...)`), sama seperti `tglCheck` yang sudah ada.
>
> `createdAt` di log adalah waktu sebenarnya (UTC asli). Tampilkan dengan konversi ke waktu lokal seperti biasa.

### 3.1 Tambah

`POST /hr/absensiInOut` (wajib login)

```json
{
  "id_karyawan": 44,
  "type_check": "0",
  "date": "2026-11-27",
  "jam": "08:00:00",
  "note": "Lupa absen masuk, konfirmasi dari atasan"
}
```

Semua field wajib. Response `200`, sama seperti sekarang:

```json
{
  "data": {
    "userid": 44,
    "checktype": "0",
    "checktime": "2026-11-27T08:00:00.000Z",
    "is_active": true,
    "...": "..."
  }
}
```

### 3.2 Ubah

`PUT /hr/absensiInOut` (wajib login)

```json
{
  "id_karyawan": 44,
  "checktime": "2026-11-27T08:00:00.000Z",
  "type_check": "1",
  "date": "2026-11-27",
  "jam": "17:05:00",
  "note": "Salah input, seharusnya absen pulang"
}
```

| Field | Wajib | Keterangan |
|---|---|---|
| `id_karyawan` | Ya | |
| `checktime` | Ya | Data **yang mau diubah** (nilai `checkTime` dari GET) |
| `type_check` | Salah satu | Tipe baru |
| `date` + `jam` | Salah satu | Waktu baru. Keduanya harus dikirim bersamaan |
| `note` | Ya | |

Minimal salah satu dari `type_check` atau `date` + `jam` harus diisi. Response `200`, sama seperti sekarang:

```json
{ "msg": "update success" }
```

### 3.3 Hapus

`DELETE /hr/absensiInOut` (wajib login). Data dikirim lewat **body**, sama seperti sekarang:

```json
{
  "id_karyawan": 44,
  "checktime": "2026-11-27T08:00:00.000Z",
  "note": "Data ganda dari mesin"
}
```

Response `200`, sama seperti sekarang:

```json
{ "msg": "delete success" }
```

Data tidak benar-benar dihapus (hanya dinonaktifkan), tapi tidak muncul lagi di `GET /hr/absensiInOut`.

> Beberapa library HTTP tidak mengirim body pada `DELETE` secara default. Di axios pakai `axios.delete(url, { data: { ... } })`.

### 3.4 Lihat log

`GET /hr/absensiInOut/log` (wajib login)

| Query | Wajib | Keterangan |
|---|---|---|
| `id_karyawan` | Tidak | Karyawan pemilik absen |
| `action` | Tidak | `add` / `update` / `delete` |
| `id_user` | Tidak | User yang melakukan action |
| `startDate`, `endDate` | Tidak | Rentang **tanggal action** (WIB), `YYYY-MM-DD`. Harus dikirim berdua |
| `page`, `limit` | Tidak | Paginasi. Tanpa ini, semua data dikembalikan |

Urutan: action terbaru dulu.

Contoh:

```text
GET /hr/absensiInOut/log?id_karyawan=44&startDate=2026-11-01&endDate=2026-11-30&page=1&limit=20
```

Response `200`:

```json
{
  "data": [
    {
      "id": 12,
      "action": "update",
      "note": "Salah input, seharusnya absen pulang",
      "userid": 44,
      "checktime_lama": "2026-11-27T08:00:00.000Z",
      "checktype_lama": "0",
      "checktime_baru": "2026-11-27T17:05:00.000Z",
      "checktype_baru": "1",
      "id_user": 7,
      "id_karyawan_user": 102,
      "nama_user": "Admin HR",
      "ip_address": "192.168.1.20",
      "user_agent": "Mozilla/5.0 ...",
      "createdAt": "2026-11-29T03:15:42.000Z",
      "karyawan": { "userid": 44, "name": "Budi" },
      "user": { "id": 7, "nama": "Admin HR", "email": "hr@example.com" }
    }
  ],
  "total_page": 3
}
```

`total_page` hanya ada kalau `page` dan `limit` dikirim.

Isi kolom lama/baru per action:

| `action` | `checktime_lama` / `checktype_lama` | `checktime_baru` / `checktype_baru` |
|---|---|---|
| `add` | `null` | Data yang ditambahkan |
| `update` | Data sebelum diubah | Data sesudah diubah |
| `delete` | Data yang dihapus | `null` |

Pada `update`, field yang tidak diubah tetap terisi dengan nilai lamanya di kolom `_baru`. Contohnya, kalau hanya tipe yang diubah, `checktime_baru` sama dengan `checktime_lama`. Untuk menandai bagian yang berubah, bandingkan kedua nilainya.

`nama_user` adalah nama user **saat action dilakukan**. `user.nama` adalah nama user saat ini.

---

## 4. Error

| Status | `msg` | Kapan |
|---|---|---|
| `400` | `note wajib diisi` | `note` kosong atau hanya spasi (tambah, ubah, hapus) |
| `400` | `id_karyawan, type_check, date, dan jam wajib diisi` | Tambah, ada field yang kosong |
| `400` | `id_karyawan dan checktime wajib diisi` | Ubah / hapus, ada field yang kosong |
| `400` | `format date / jam tidak valid` | Tambah / ubah |
| `400` | `tidak ada data yang diubah` | Ubah tanpa `type_check` maupun `date` + `jam` |
| `404` | `data absen tidak ditemukan` | Ubah / hapus: data tidak ada, sudah dihapus, atau `checktime` formatnya berbeda dengan yang dari GET |
| `500` | `pliss login` | Tidak ada cookie login. Arahkan ke halaman login |
| `403` | `Access token invalid.` (field `message`) | Token tidak valid / kedaluwarsa. Arahkan ke halaman login |
| `500` | Pesan dari database | Kesalahan lain di server. Tampilkan `msg` apa adanya |

Kalau request gagal, **tidak ada data yang berubah dan tidak ada log yang tercatat.**

---

## 5. Checklist Perubahan Frontend

- [ ] Tambah input **Catatan** (wajib) di aksi tambah, ubah, dan hapus
- [ ] Kirim `note` di body POST, PUT, dan DELETE (DELETE lewat body)
- [ ] Pastikan request membawa cookie login (`withCredentials: true` di axios, kalau belum)
- [ ] Untuk ubah / hapus, kirim `checktime` persis dari `checkTime` di GET
- [ ] Tangani `400`, `404`, dan error login (bagian 4)
- [ ] Halaman / tab **Riwayat perubahan absen** dari `GET /hr/absensiInOut/log`
- [ ] Tampilkan `checktime_*` dengan jam UTC (bagian 3.0), dan `createdAt` dengan waktu lokal
