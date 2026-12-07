# Frontend: Umur Sparepart Berkurang dari Finish LKH

Dokumen ini untuk tim frontend yang mengerjakan **master mesin tahapan** (produksi) dan halaman **maintenance / sparepart**.

Umur sparepart (`sisa_umur`) sekarang **berkurang otomatis saat LKH di-finish**. Besarnya pengurangan adalah `baik + rusak_sebagian + rusak_total` dari final result LKH itu.

Supaya sistem tahu sparepart mesin mana yang dikurangi, **mesin produksi harus dipetakan ke mesin maintenance**. Pemetaan dilakukan di master mesin tahapan.

Perubahan untuk frontend:

1. Field baru **`id_mesin_mtc`** di form master mesin tahapan (bagian 2).
2. Dua endpoint kurang umur yang lama **dihapus** (bagian 4).
3. Finish LKH **tidak berubah** dari sisi request dan response (bagian 3).
4. Endpoint baru untuk menampilkan **log pengurangan umur** (bagian 6).

---

## 1. Alur

```text
Operator finish LKH
 └─ final result LKH (proses terbaru yang qty-nya tidak 0)
     └─ jumlah = baik + rusak_sebagian + rusak_total
         └─ mesin produksi (master mesin tahapan) → mesin maintenance (id_mesin_mtc)
             ├─ belum dipetakan → umur sparepart TIDAK berkurang
             └─ sudah dipetakan → sisa_umur semua sparepart di mesin maintenance itu
                                  berkurang sebesar jumlah (kecuali sparepart jenis "service")
```

- Finish ulang LKH yang sama **tidak mengurangi dua kali**. Kalau qty atau mesinnya berubah, yang diterapkan hanya selisihnya.
- Mesin produksi yang tidak jelas, misalnya `R700 / SM`, `Outsource`, atau `MANUAL`, boleh **dibiarkan kosong**. Hasil LKH di mesin itu tidak mengurangi umur sparepart mana pun.

---

## 2. Master Mesin Tahapan: field `id_mesin_mtc`

### 2.1 Tampilan form

Tambahkan dropdown **Mesin Maintenance** (opsional) di form tambah dan edit mesin tahapan:

```text
Kode Mesin          [ R700            ]
Nama Mesin          [ R700            ]
Tipe Kapasitas      [ ...           ▾ ]
Mesin Maintenance   [ R700          ▾ ]   ← baru, boleh kosong
                      (kosong = tidak mengurangi umur sparepart)
```

Isi dropdown diambil dari daftar mesin maintenance:

`GET /master/mesin` (tanpa `page`/`limit`). Response berupa **array langsung**, bukan `{ data }`:

```json
[
  { "id": 2, "nama_mesin": "R700", "kode_mesin": "dfger548746", "serial_number": "...", "bagian_mesin": "...", "lokasi_mesin": "..." },
  { "id": 5, "nama_mesin": "SM ", "kode_mesin": "dbdfg5y54", "...": "..." }
]
```

Tampilkan `nama_mesin` sebagai label dan kirim `id` sebagai nilai.

> Nama dan kode mesin maintenance **tidak selalu sama** dengan mesin produksi. Contohnya, kode R700 di maintenance adalah `dfger548746`, dan ada `POND MANUAL 1` serta `POND MANUAL 3`. Karena itu pemetaannya dipilih manual oleh user, tidak dicocokkan otomatis.

### 2.2 Create

`POST /master/mesinTahapan` (wajib login)

```json
{
  "kode_mesin": "R700",
  "nama_mesin": "R700",
  "type_kapasitas": "...",
  "allow_concurrent": false,
  "id_mesin_mtc": 2
}
```

`id_mesin_mtc` **opsional**. Kalau tidak dikirim, dikirim `null`, atau dikirim `""`, mesin tidak dipetakan.

### 2.3 Update

`PUT /master/mesinTahapan/:id` (wajib login)

| Nilai `id_mesin_mtc` yang dikirim | Hasil |
|---|---|
| Tidak dikirim | Pemetaan **tidak berubah** |
| `null` atau `""` | Pemetaan **dikosongkan** |
| Angka (id mesin maintenance) | Pemetaan **diganti** |

Untuk tombol atau opsi "kosongkan", kirim `"id_mesin_mtc": null` secara eksplisit.

### 2.4 Get

`GET /master/mesinTahapan/:id?` sekarang mengirim `id_mesin_mtc` dan objek `mesin_mtc` (list maupun detail):

```json
{
  "id": 2,
  "kode_mesin": "R700",
  "nama_mesin": "R700",
  "id_mesin_mtc": 2,
  "type_kapasitas": "...",
  "allow_concurrent": false,
  "is_active": true,
  "mesin_mtc": { "id": 2, "nama_mesin": "R700", "kode_mesin": "dfger548746" }
}
```

Mesin yang belum dipetakan: `"id_mesin_mtc": null` dan `"mesin_mtc": null`.

Saran: di tabel master mesin tahapan, tambahkan kolom **Mesin Maintenance**. Tampilkan `mesin_mtc.nama_mesin`, atau `-` / badge "Belum dipetakan" kalau `null`, supaya mudah melihat mesin mana yang belum diisi.

### 2.5 Error

| Status | `msg` | Kapan |
|---|---|---|
| `400` | `mesin maintenance tidak ditemukan` | `id_mesin_mtc` tidak ada di master mesin maintenance |
| `404` | `nama mesin wajib di isi!!` | (lama) create tanpa `nama_mesin` |
| `404` | `Data tidak ditemukan` | (lama) update id yang tidak ada |

---

## 3. Finish LKH

`PUT /produksi/lkh/finish/:id`: request dan response **tidak berubah**.

Pengurangan umur berjalan otomatis di dalam proses finish. Kalau terjadi error saat mengurangi umur (seharusnya jarang), **finish ikut gagal** dengan response `400` seperti error finish biasa. Tampilkan `msg` dari backend.

---

## 4. Endpoint yang Dihapus

| Endpoint lama | Pengganti |
|---|---|
| `PUT /master/sparepartKurangUmur` (body `nama_mesin`, `jumlah`) | Otomatis dari finish LKH |
| `GET /master/sparepartKurangUmurPerhari` | Otomatis dari finish LKH |

Kedua endpoint sekarang mengembalikan **404**. **Hapus semua pemanggilan** ke endpoint ini dari frontend, termasuk tombol, scheduler, atau halaman lain yang masih memakainya.

---

## 5. Data Sparepart

Field sparepart (`GET /master/sparepart`) **tidak berubah**. Yang berubah hanya **cara `sisa_umur` berkurang**.

- `sisa_umur` bisa **negatif** (sparepart sudah melewati umurnya). Tampilkan nilai negatif apa adanya atau dengan penanda, misalnya warna merah atau label "Lewat umur". Jangan dipaksa menjadi 0.
- Sparepart `jenis_part = "service"` tidak memakai `sisa_umur`, jadi tidak ikut berkurang.

Riwayat pengurangan umur bisa ditampilkan lewat endpoint log (bagian 6). Riwayat **pergantian** sparepart (saat umur di-reset penuh) ada di [frontend-histori-pergantian-sparepart.md](frontend-histori-pergantian-sparepart.md).

---

## 6. Log Kurang Umur

`GET /mtc/kurangUmurSparepart/log` (wajib login)

Menampilkan riwayat pengurangan umur sparepart, baik dari finish LKH maupun dari data lama (endpoint lama, sampai Agustus 2025). Diurutkan dari yang **terbaru**.

### 6.1 Query parameter

Semua opsional.

| Parameter | Keterangan |
|---|---|
| `page` | Halaman, default `1` |
| `limit` | Jumlah per halaman, default `20`, maksimal `200` |
| `id_mesin` | Filter mesin maintenance (`id` dari `GET /master/mesin`) |
| `id_mesin_tahapan` | Filter mesin produksi (`id` dari `GET /master/mesinTahapan`) |
| `id_jo` | Filter satu JO |
| `id_produksi_lkh` | Filter satu LKH |
| `search` | Cari berdasarkan nomor JO (sebagian, misalnya `2612`) |
| `start_date`, `end_date` | Rentang tanggal log dibuat (`YYYY-MM-DD`). Keduanya harus diisi |
| `sumber` | `lkh` = hanya dari finish LKH, `lama` = hanya data lama. Kosong = semua |

Contoh:

```text
GET /mtc/kurangUmurSparepart/log?id_mesin=2&start_date=2026-12-01&end_date=2026-12-31&page=1&limit=20
```

### 6.2 Response

```json
{
  "succes": true,
  "status_code": 200,
  "data": [
    {
      "id": 2401,
      "id_mesin": 2,
      "jumlah_dikurangi": 1000,
      "id_jo": 812,
      "no_jo": "JO-2612-0045",
      "id_produksi_lkh": 55,
      "id_produksi_lkh_proses": 101,
      "id_mesin_tahapan": 2,
      "baik": 900,
      "rusak_sebagian": 50,
      "rusak_total": 50,
      "sumber": "lkh",
      "createdAt": "2026-12-07T08:15:00.000Z",
      "updatedAt": "2026-12-07T08:15:00.000Z",
      "mesin": { "id": 2, "nama_mesin": "R700", "kode_mesin": "dfger548746" },
      "mesin_tahapan": { "id": 2, "nama_mesin": "R700", "kode_mesin": "R700" },
      "produksi_lkh": {
        "id": 55,
        "no_jo": "JO-2612-0045",
        "no_io": "IO-2611-0123",
        "customer": "PT Contoh",
        "produk": "Box A",
        "operator": { "id": 14, "nama": "Andi" },
        "tahapan": { "id": 1, "nama_tahapan": "Cetak" }
      }
    }
  ],
  "total_data": 255,
  "total_page": 13,
  "total_dikurangi": 1250000
}
```

| Field | Keterangan |
|---|---|
| `jumlah_dikurangi` | Angka (number). **Positif** = umur dikurangi, **negatif** = umur dikembalikan (koreksi saat LKH di-finish ulang) |
| `sumber` | `lkh` atau `lama` |
| `mesin` | Mesin maintenance yang sparepart-nya dikurangi |
| `mesin_tahapan` | Mesin produksi di LKH. `null` untuk data lama dan baris koreksi |
| `produksi_lkh` | Info LKH: JO, IO, customer, produk, operator, tahapan. `null` untuk data lama |
| `baik`, `rusak_sebagian`, `rusak_total` | Qty final result LKH **saat log dibuat** (total, bukan selisih). `null` untuk data lama dan baris koreksi |
| `total_data`, `total_page` | Untuk pagination |
| `total_dikurangi` | Jumlah `jumlah_dikurangi` **semua log yang cocok dengan filter**, bukan hanya halaman ini |

### 6.3 Jenis baris

| Jenis | Ciri | Tampilan yang disarankan |
|---|---|---|
| Pengurangan dari LKH | `sumber = "lkh"`, `jumlah_dikurangi` > 0, `mesin_tahapan` terisi | Normal |
| Koreksi finish ulang | `sumber = "lkh"`, `jumlah_dikurangi` < 0 | Badge "Koreksi", angka hijau, misalnya `+1.200` (umur dikembalikan) |
| Data lama | `sumber = "lama"`, kolom LKH/JO `null` | Badge "Manual (lama)", kolom JO/LKH tampil `-` |

Satu LKH bisa punya beberapa baris, misalnya saat qty diubah lalu di-finish ulang. **Jumlah `jumlah_dikurangi` per LKH per mesin** adalah total pengurangan yang berlaku.

### 6.4 Saran tampilan

```text
Log Kurang Umur Sparepart
Filter: [Mesin MTC ▾] [Mesin Produksi ▾] [Periode] [Cari No JO] [Sumber: Semua ▾]

Total dikurangi (sesuai filter): 1.250.000

┌──────────────────┬──────────┬──────────────┬─────────────┬───────────┬──────────┬────────────────────┬────────────┐
│ Waktu            │ Mesin MTC│ Mesin Produksi│ No JO       │ Tahapan   │ Operator │ Baik / RS / RT     │ Dikurangi  │
├──────────────────┼──────────┼──────────────┼─────────────┼───────────┼──────────┼────────────────────┼────────────┤
│ 07-12-2026 15:15 │ R700     │ R700         │ JO-2612-0045│ Cetak     │ Andi     │ 900 / 50 / 50      │ -1.000     │
│ 07-12-2026 16:02 │ R700     │ -            │ JO-2612-0045│ -         │ -        │ -                  │ +1.200 Koreksi │
│ 07-08-2025 20:59 │ GTO      │ -            │ -           │ -         │ -        │ -                  │ -2.800 Manual (lama) │
└──────────────────┴──────────┴──────────────┴─────────────┴───────────┴──────────┴────────────────────┴────────────┘
```

Tempat yang cocok untuk log ini:

- **halaman sparepart / mesin maintenance**: tab "Riwayat Umur", panggil dengan `id_mesin`;
- **detail JO / LKH**: panggil dengan `id_jo` atau `id_produksi_lkh` untuk melihat mesin mana yang terkurangi oleh JO itu.

Satu log berlaku untuk **semua sparepart** (selain `service`) di mesin maintenance itu, jadi log ini per mesin, bukan per sparepart.

### 6.5 Error

| Status | `msg` | Kapan |
|---|---|---|
| `500` | pesan error server | Kesalahan server |

---

## 7. Checklist Perubahan Frontend

- [ ] Dropdown **Mesin Maintenance** (`id_mesin_mtc`) di form tambah/edit master mesin tahapan, dari `GET /master/mesin`
- [ ] Opsi mengosongkan pemetaan (kirim `id_mesin_mtc: null`)
- [ ] Kolom **Mesin Maintenance** di tabel master mesin tahapan (`mesin_mtc.nama_mesin`, atau penanda "Belum dipetakan")
- [ ] Tampilkan error `mesin maintenance tidak ditemukan`
- [ ] Hapus pemanggilan `PUT /master/sparepartKurangUmur` dan `GET /master/sparepartKurangUmurPerhari`
- [ ] Tampilan `sisa_umur` negatif di halaman sparepart
- [ ] Halaman / tab **Log Kurang Umur** dari `GET /mtc/kurangUmurSparepart/log`, dengan filter, pagination, dan `total_dikurangi`
- [ ] Bedakan tampilan baris pengurangan, koreksi (`jumlah_dikurangi` negatif), dan data lama (`sumber = "lama"`)
