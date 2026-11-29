# Frontend: Input Density di Pengecekan Periode Cetak

Dokumen ini untuk tim frontend QC. Isinya tambahan input **density** di setiap pengecekan periode inspeksi cetak (periode point):

- satu pengecekan bisa punya beberapa density, **satu per warna** (`color_name` + `density`);
- density **opsional**, jadi pengecekan tetap bisa diselesaikan tanpa density;
- tidak ada standar atau hasil OK/NG, density hanya dicatat.

Endpoint lain dan alur inspeksi cetak tidak berubah.

---

## 1. Alur Layar

Di form **stop / selesai pengecekan periode** (yang sekarang berisi numerator, jumlah sampling, eye c, catatan, dan defect), tambahkan bagian **Density**:

```text
Density (opsional)
┌──────────────────┬──────────┬───┐
│ Warna            │ Density  │   │
├──────────────────┼──────────┼───┤
│ BLACK            │ [ 1.45 ] │ ✕ │
│ TC 3906          │ [ 1.20 ] │ ✕ │
│ TC 0607          │ [      ] │ ✕ │
└──────────────────┴──────────┴───┘
[+ Tambah warna]
```

1. Saat form dibuka, isi daftar warna otomatis dari data inspeksi cetak (bagian 1.1).
2. User mengisi angka density per warna. Nama warna boleh diedit, baris boleh dihapus, dan warna boleh ditambah.
3. **Baris yang density-nya kosong jangan dikirim.** Backend menolak baris tanpa angka density (bagian 3).
4. Kalau semua density kosong, `data_density` boleh tidak dikirim, atau dikirim `[]`. Bedanya ada di bagian 2.1.

Kalau form dibuka lagi untuk pengecekan yang sudah punya density, isi form dari data density yang tersimpan (bagian 2.2), bukan dari daftar warna JO.

### 1.1 Mengisi daftar warna dari data JO

Data inspeksi cetak (`GET /qc/cs/inspeksiCetak/:id`) punya `warna_depan` dan `warna_belakang`. Contoh isinya:

| Isi | Warna yang diambil |
|---|---|
| `"3 - BLACK, TC 3906, TC 0607, , , , ,"` | `BLACK`, `TC 3906`, `TC 0607` |
| `"4 - CYAN, MAGENTA, YELLOW, BLACK"` | `CYAN`, `MAGENTA`, `YELLOW`, `BLACK` |
| `"HITAM, , , , , , ,"` | `HITAM` |
| `"-"` atau `null` | (tidak ada) |

Contoh fungsi:

```js
// gabungkan warna depan + belakang, buang awalan jumlah warna ("3 - "),
// isian kosong / "-", dan nama yang dobel
const parseWarna = (...sumber) => {
  const hasil = [];
  for (const teks of sumber) {
    if (!teks || teks.trim() === "-") continue;
    const tanpaJumlah = teks.replace(/^\s*\d+\s*-\s*/, "");
    for (const bagian of tanpaJumlah.split(",")) {
      const nama = bagian.trim();
      if (nama && nama !== "-" && !hasil.includes(nama)) hasil.push(nama);
    }
  }
  return hasil;
};

// parseWarna(data.warna_depan, data.warna_belakang)
// → ["BLACK", "TC 3906", "TC 0607"]
```

Density tidak membedakan sisi depan dan belakang. Warna yang sama di kedua sisi cukup muncul sekali. Kalau user tetap ingin mencatat dua nilai, mereka bisa menambah baris dengan nama yang dibedakan, misalnya `BLACK (belakang)`.

---

## 2. Endpoint

### 2.1 Stop pengecekan periode

`PUT /qc/cs/inspeksiCetakPeriodePoint/stop/:id` (wajib login)

Body sama seperti sekarang, ditambah `data_density`:

```json
{
  "lama_pengerjaan": 12,
  "numerator": "12345",
  "jumlah_sampling": "50",
  "eye_c": "ok",
  "catatan": "Aman",
  "data_defect": [
    { "id": 101, "kode": "C01", "hasil": "ok", "jumlah_defect": 0 }
  ],
  "data_density": [
    { "color_name": "BLACK", "density": 1.45 },
    { "color_name": "TC 3906", "density": 1.2 }
  ]
}
```

| Field `data_density` | Wajib | Keterangan |
|---|---|---|
| `color_name` | Ya (per baris) | Teks nama warna |
| `density` | Ya (per baris) | **Angka**, boleh desimal. String angka (`"1.45"`) juga diterima |

Perilaku `data_density`:

| Yang dikirim | Hasil |
|---|---|
| Tidak dikirim (atau `null`) | Density pengecekan ini **tidak diubah** |
| Array berisi | Density pengecekan ini **diganti** dengan isi array. Aman kalau stop dikirim ulang |
| `[]` | Density pengecekan ini **dihapus** |

Urutan baris disimpan sesuai urutan di array.

Response `200`, sama seperti sekarang:

```json
{ "msg": "Stop Successful" }
```

Kalau gagal, **tidak ada yang tersimpan**: defect, data pengecekan, dan density semuanya batal.

### 2.2 Ambil data inspeksi cetak

`GET /qc/cs/inspeksiCetak/:id`

Setiap item di `inspeksi_cetak_periode[].inspeksi_cetak_periode_point[]` sekarang punya array `inspeksi_cetak_periode_density`:

```json
{
  "data": {
    "id": 55,
    "warna_depan": "3 - BLACK, TC 3906, TC 0607, , , , ,",
    "warna_belakang": null,
    "inspeksi_cetak_periode": [
      {
        "id": 30,
        "inspeksi_cetak_periode_point": [
          {
            "id": 210,
            "status": "done",
            "numerator": "12345",
            "inspektor": { "...": "..." },
            "inspeksi_cetak_periode_defect": [],
            "inspeksi_cetak_periode_density": [
              {
                "id": 1,
                "id_inspeksi_cetak_periode_point": 210,
                "color_name": "BLACK",
                "density": 1.45,
                "createdAt": "2026-11-29T05:00:00.000Z",
                "updatedAt": "2026-11-29T05:00:00.000Z"
              },
              {
                "id": 2,
                "id_inspeksi_cetak_periode_point": 210,
                "color_name": "TC 3906",
                "density": 1.2,
                "createdAt": "2026-11-29T05:00:00.000Z",
                "updatedAt": "2026-11-29T05:00:00.000Z"
              }
            ]
          }
        ]
      }
    ]
  }
}
```

- `density` dikirim sebagai **angka** (number), bukan string.
- Pengecekan tanpa density punya array kosong `[]`.
- Density **hanya ada di GET by id**. GET list (`page` + `limit`) tidak berubah.

Pakai data ini untuk:
- mengisi form saat pengecekan dibuka lagi;
- menampilkan density di detail dan history inspeksi cetak, misalnya tabel warna × pengecekan ke-1, ke-2, dan seterusnya.

### 2.3 Hapus pengecekan periode

`DELETE /qc/cs/inspeksiCetakPeriodePoint/delete/:id` tidak berubah. Density pengecekan itu ikut terhapus.

---

## 3. Error

Semua error berupa `400` dengan field `msg`:

| `msg` | Kapan |
|---|---|
| `data_density harus berupa array` | `data_density` dikirim tapi bukan array |
| `color_name density baris ke-N wajib di isi` | Ada baris tanpa nama warna (N mulai dari 1) |
| `density untuk warna <nama> harus berupa angka` | Density kosong atau bukan angka |
| `Incomplite Data` | Validasi lama: lama pengerjaan, numerator, jumlah sampling, atau defect kosong |
| `data defect dengan kode <kode> wajib di isi` | Validasi lama: ada defect tanpa hasil |

---

## 4. Checklist Perubahan Frontend

- [ ] Bagian **Density** di form stop pengecekan periode (tabel warna + density, tambah/hapus baris)
- [ ] Isi otomatis daftar warna dari `warna_depan` + `warna_belakang` (bagian 1.1)
- [ ] Kalau pengecekan sudah punya density, isi form dari `inspeksi_cetak_periode_density`
- [ ] Kirim `data_density`, tanpa baris yang density-nya kosong, dengan `density` sebagai angka
- [ ] Tampilkan density di detail / history inspeksi cetak
- [ ] Tampilkan `msg` error dari backend
