# Frontend: Tujuan Tiket Diganti dari Department ke Divisi

Tujuan tiket sekarang memakai **divisi** (`ms_divisi`), bukan department (`ms_department`). Perubahan ini berlaku di Master Kode Produksi, tiket Maintenance, Kendala LKH, NCR, dan CAPA.

```
Master Kode Produksi (target_divisi)
        │ operator isi kendala di LKH
        ▼
Tiket Maintenance / Kendala LKH  (data_divisi)
        │ validasi QC / analisis MTC
        ▼
NCR  (data_divisi)
        │ QA + MR sesuai
        ▼
CAPA (id_divisi, divisi), satu tiket per divisi
```

Detail lengkap NCR dan CAPA ada di [flow-ncr-capa.md](flow-ncr-capa.md). Dokumen ini merangkum semua yang harus diubah di frontend.

---

## 1. Ringkasan Perubahan

| Sebelumnya | Sekarang | Berlaku di |
|---|---|---|
| `target_department` | `target_divisi` | Master Kode Produksi |
| Relasi `data_department` | Relasi `data_divisi` | Kendala LKH, Validasi QC, NCR |
| Body `data_department: [{ id_department, department }]` | Body `data_divisi: [{ id_divisi, divisi }]` | Create tiket Maintenance, Kendala LKH, NCR manual, update NCR |
| Field `id_department`, `department` | Tambahan field `id_divisi`, `divisi` | Kendala LKH tiket, CAPA, baris `data_divisi` |
| Filter `?id_department=` | Tambahan filter `?id_divisi=11,24` | Kendala LKH tiket, NCR, CAPA |

Field department **tidak dihapus**. Tiket lama tetap berisi department, dengan divisi bernilai `null`. Lihat bagian 7.

---

## 2. Sumber Pilihan Divisi

`GET /master/hr/divisi?is_active=true`

```json
{
  "data": [
    { "id": 11, "nama_divisi": "Maintenance", "is_active": true },
    { "id": 24, "nama_divisi": "Production", "is_active": true }
  ]
}
```

Divisi milik user yang login ada di `divisi_bawahan` dari response login, berupa array id divisi. Pakai nilai ini untuk filter tiket masuk per divisi.

---

## 3. Master Kode Produksi

### 3.1 Create dan Update

`POST /master/produksi/kodeProduksi`
`PUT /master/produksi/kodeProduksi/:id`

```json
{
  "kode": "A01",
  "proses_produksi": "Cetak",
  "id_tahapan_produksi": 3,
  "target_divisi": [11, 24]
}
```

- Kirim **array angka**, bukan string JSON. Backend tetap bisa membaca string, tapi array lebih aman.
- Pada update, kirim `[]` untuk mengosongkan. Kalau field tidak dikirim, nilainya tidak berubah.
- `target_department` tidak lagi disimpan. Jangan dikirim.

### 3.2 List dan Detail

`GET /master/produksi/kodeProduksi/:id?`

Response berisi `target_divisi` (array id divisi) dan `target_department` (id department lama). Backend tidak mengembalikan nama divisi, jadi frontend memetakan id ke nama dari data di bagian 2.

`target_department` hanya untuk referensi saat mengisi ulang `target_divisi`. Tampilkan sebagai info read-only, atau sembunyikan.

> Semua kode produksi perlu diisi ulang `target_divisi`-nya. Selama masih kosong, tiket tetap terbentuk tapi tanpa divisi tujuan, dan NCR-nya tidak akan menghasilkan CAPA.

### 3.3 Waste Kendala Formatting

`GET /master/produksi/wasteAllKendalaFormating`

Ada field baru `target_divisi` di setiap item. `target_department` tetap ada dengan bentuk yang sama.

```json
{
  "e_kode_produksi": "A01",
  "target_department": [{ "id_department": "2", "nama_department": "MAINTENANCE" }],
  "target_divisi": [{ "id_divisi": "11", "nama_divisi": "Maintenance" }]
}
```

---

## 4. Tiket Maintenance

`POST /ticket`

```json
{
  "kode_lkh": "A01",
  "mesin": "SM 102",
  "data_divisi": [
    { "id_divisi": 11, "divisi": "Maintenance" }
  ]
}
```

`data_department` diganti `data_divisi`. Field lain di body tidak berubah.

Response GET tiket maintenance tidak berubah, karena relasi divisi memang tidak ikut dikembalikan di sana.

---

## 5. Kendala LKH

### 5.1 Create

`POST /kendalaLkh`

```json
{
  "kode_lkh": "A01",
  "no_jo": "JO-001",
  "data_divisi": [
    { "id_divisi": 24, "divisi": "Production" }
  ]
}
```

`data_divisi` **wajib dikirim** sebagai array. Kalau tidak dikirim, API membalas 400.

### 5.2 List dan Antrean Validasi QC

`GET /kendalaLkh/:id?` dan `GET /ValidasiQc`

Relasi `data_department` diganti `data_divisi`:

```json
"data_divisi": [
  {
    "id": 501,
    "id_kendala_lkh": 320,
    "id_department": null,
    "department": null,
    "id_divisi": 24,
    "divisi": "Production"
  }
]
```

Setelah QC memvalidasi, backend membuat **satu tiket Kendala LKH per divisi** di `data_divisi`.

### 5.3 Tiket Kendala LKH per Divisi

`GET /kendalaLkhTiket/:id?`

| Param | Keterangan |
|---|---|
| `id_divisi` | **Baru.** Boleh lebih dari satu: `?id_divisi=11,24` |
| `divisi_bawahan` | **Baru.** `true`: hanya tiket untuk divisi bawahan user login (aturan di bagian 6) |
| `divisi` | **Baru.** Nama divisi |
| `id_department`, `department` | Tetap ada, hanya untuk tiket lama |

Setiap tiket punya field baru `id_divisi` dan `divisi`.

Kalau `id_divisi` tidak berisi angka yang valid, API membalas `400 { "msg": "id_divisi tidak valid" }`.

Endpoint ini tidak mewajibkan login, **kecuali** saat `divisi_bawahan=true` dikirim. Request itu harus membawa cookie login. Tanpa cookie, API membalas `500 { "msg": "pliss login" }`.

User tanpa divisi bawahan mendapat `{ "total_page": 0, "data": [], "offset": <page>, "limit": <limit> }`, atau `{ "data": [] }` tanpa pagination.

---

## 6. NCR dan CAPA

Detailnya ada di [flow-ncr-capa.md](flow-ncr-capa.md) bagian 4a, 5, dan 6. Ringkasnya:

| Endpoint | Perubahan |
|---|---|
| `GET /ncr/:id?` | Relasi `data_department` diganti `data_divisi`. Filter baru `id_divisi` (boleh dipisah koma), `divisi`, dan `divisi_bawahan=true` |
| `POST /ncr` | Body `data_department` diganti `data_divisi: [{ id_divisi, divisi, ketidaksesuaian: [{ ketidaksesuaian }] }]` |
| `PUT /ncr/:id` | Body `data_department` diganti `data_divisi: [{ id, id_divisi, divisi, data_ketidaksesuaian }]`. Boleh tidak dikirim jika hanya mengubah header |
| `PUT /ncr/department/:id` | Body sekarang `{ "id_divisi": 11, "divisi": "Maintenance" }`. Path tidak berubah, `:id` = `data_divisi[].id` |
| `GET /ncr/rekap/divisi` | **Baru.** Rekap NCR per divisi dan keseluruhan, dibagi per bulan, dengan daftar tiket. `start_date` & `end_date` **wajib** (default frontend: bulan berjalan). Filter `id_divisi` boleh beberapa sekaligus. Hanya divisi yang punya NCR; NCR department tidak direkap. Detail di flow-ncr-capa.md bagian 5.6 |
| `GET /capa/rekap/divisi` | **Baru.** Sama seperti rekap NCR, untuk CAPA. Detail di flow-ncr-capa.md bagian 6.5 |
| `GET /capa/:id?` | Field baru `id_divisi`, `divisi`. Filter baru `id_divisi` (boleh dipisah koma), `divisi`, dan `divisi_bawahan=true` |

### Filter `divisi_bawahan=true`

Tersedia di `GET /ncr`, `GET /ncr/rekap/divisi`, `GET /capa`, `GET /capa/rekap/divisi`, dan `GET /kendalaLkhTiket`. Backend memakai divisi bawahan user login, jadi frontend tidak perlu mengirim daftar id divisi.

Contoh untuk NCR:

```
GET /ncr?divisi_bawahan=true&bagian_tiket=incoming&page=1&limit=10
```

- Backend membaca `divisi_bawahan` dari data user terbaru di database, bukan dari token login. Perubahan divisi bawahan oleh HR langsung berlaku tanpa login ulang.
- Bisa digabung dengan `id_divisi` untuk mempersempit, misalnya `?divisi_bawahan=true&id_divisi=13`. Divisi di luar divisi bawahan user diabaikan.
- User yang tidak punya divisi bawahan mendapat `{ "data": [], "total_page": 0 }`.
- Tiket lama, serta NCR/CAPA dari inspeksi QC, tidak ikut tampil (lihat bagian 7).

Menu CAPA masuk per divisi:

```
GET /capa?divisi_bawahan=true&bagian_tiket=incoming&page=1&limit=10
```

---

## 7. Data Lama dan Inspeksi QC

Tiket yang dibuat sebelum perubahan ini **tidak dikonversi**. Isinya hanya department, dengan `id_divisi` dan `divisi` bernilai `null`.

NCR tipe `qty` dari inspeksi QC **masih memakai department**, begitu juga CAPA turunannya. Bagian ini belum ikut diganti.

Aturan tampilan:

- Nama tujuan: tampilkan `divisi ?? department`.
- Filter by divisi (`id_divisi`) **tidak** menampilkan tiket lama maupun NCR/CAPA dari inspeksi QC. Selama masih ada tiket lama yang berjalan, sediakan juga tampilan atau filter `id_department` untuk tiket tersebut.

Saat dokumen ini ditulis, masih ada sekitar 4.000 tiket Kendala LKH berstatus `incoming` dan 200 NCR yang menunggu validasi QA, semuanya hanya berisi department.

---

## 8. Checklist Frontend

- [ ] Form Master Kode Produksi: ganti pilihan department dengan pilihan divisi dari `GET /master/hr/divisi?is_active=true`, lalu kirim `target_divisi` sebagai array id.
- [ ] Form create tiket Maintenance (`POST /ticket`): kirim `data_divisi`.
- [ ] Form create Kendala LKH (`POST /kendalaLkh`): kirim `data_divisi`.
- [ ] List Kendala LKH dan antrean Validasi QC: baca `data_divisi`, bukan `data_department`.
- [ ] Menu tiket Kendala LKH per divisi: pakai `GET /kendalaLkhTiket?divisi_bawahan=true`, dan kirim cookie login.
- [ ] NCR: baca `data_divisi`, dan kirim `data_divisi` di create dan update.
- [ ] Menu NCR per divisi: pakai `GET /ncr?divisi_bawahan=true`.
- [ ] Rekap NCR / CAPA per divisi: pakai `GET /ncr/rekap/divisi` dan `GET /capa/rekap/divisi`. `start_date` & `end_date` wajib, beri default bulan berjalan (tanggal 1 sampai akhir bulan ini).
- [ ] CAPA: tampilkan `divisi`, dan menu CAPA masuk pakai `GET /capa?divisi_bawahan=true`.
- [ ] Semua tampilan nama tujuan memakai `divisi ?? department`.
