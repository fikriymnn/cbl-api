# Template BOM per IO Mounting dan BOM Otomatis dari JO (panduan frontend)

Dokumen ini menjelaskan apa yang perlu dibuat atau diubah di frontend untuk alur BOM yang baru. Backend sudah siap. Rumus BOM sekarang ada di backend, jadi frontend tidak lagi menghitung qty BOM sendiri.

## 1. Ringkasan alur

1. Setiap IO mounting perlu **template BOM**. Isi template sama dengan isi BOM sekarang (kertas, tinta + detail, corrugated, poliban, coating, lem, lain-lain), tetapi **tanpa qty**. Qty dihitung backend dari qty pcs dan ukuran mounting.
2. Template dibuat oleh user, di-**request**, lalu di-**approve / reject kabag**. Hanya template berstatus `approved` yang bisa dipakai.
3. Saat **membuat JO**, frontend mengirim `qty_bom` (qty pcs) untuk mounting yang dipilih (`is_selected: true`). Backend langsung membuat BOM dari template mounting itu dan BOM tersebut langsung **approved**.
4. Sebelum create / update JO, frontend menampilkan **preview hasil hitung BOM** supaya user bisa mengecek datanya.
5. Saat **JO di-update**, BOM milik JO dihitung ulang memakai template approved terbaru, selama BOM PPIC untuk BOM itu belum dibuat. User perlu mengecek ulang hasilnya.

Ke depan **tidak ada lagi create maupun edit BOM manual**. BOM hanya dibuat dan diubah lewat JO. Menu BOM cukup untuk melihat BOM; BOM PPIC tetap seperti sekarang.

- **Masa transisi** (flag `BOM_WAJIB_TEMPLATE` mati): create BOM manual masih diterima, supaya alur sekarang tetap jalan selama frontend belum pindah ke alur baru.
- **Setelah flag dinyalakan:** `POST /ppic/bom` ditolak (400).
- **BOM otomatis** (`sumber = jo`) selalu ditolak (400) bila diubah lewat `PUT /ppic/bom/:id`, `request`, `approve` atau `reject`. Sembunyikan tombol-tombol itu untuk BOM `sumber = jo`.

## 2. Status template

| status | arti | aksi yang bisa dilakukan |
|---|---|---|
| `draft` | baru dibuat / sedang diedit | edit, hapus, request |
| `requested` | menunggu kabag | approve, reject (tidak bisa diedit) |
| `rejected` | ditolak kabag (`note_reject`) | edit (kembali ke draft), hapus, request |
| `approved` | **berlaku**, dipakai JO | edit, yang akan membuat **versi baru** |
| `diganti` | approved lama yang sudah diganti versi baru | hanya lihat |

Aturan versi:

- Satu mounting hanya punya **satu** template `approved`.
- Satu mounting hanya boleh punya satu versi yang sedang terbuka (`draft`, `requested` atau `rejected`).
- Mengedit template `approved` membuat versi baru (`versi` + 1) berstatus `draft`. Versi lama tetap berlaku sampai versi baru di-approve.
- Saat versi baru di-approve, versi lama menjadi `diganti`. **BOM yang sudah terbuat tetap memakai versi lamanya.** Hanya JO yang di-update yang pindah ke versi baru.

### Tanda "perlu dicek"

Jika marketing mengubah IO mounting (kertas, coating depan/belakang, lem, jumlah warna, warna depan/belakang), backend memberi tanda pada template approved mounting tersebut:

- `perlu_dicek: true`
- `alasan_perlu_dicek`, contoh `"IO mounting diubah: kertas, lem"`

Template tetap bisa dipakai. Tampilkan badge peringatan supaya user mengecek template. Tanda hilang bila:

- user menekan "Sudah dicek" (`PUT /ppic/bomTemplate/sudahDicek/:id`), atau
- versi baru template di-approve.

Perubahan ukuran mounting tidak memberi tanda, karena ukuran selalu dibaca langsung dari mounting saat menghitung.

## 3. Endpoint template

Semua endpoint memakai header auth seperti biasa.

### 3.1 Incoming template: `GET /ppic/bomTemplate/incoming`

Berisi IO mounting aktif yang **belum punya template approved**. Pakai untuk menu "Incoming Template BOM".

Query (semua opsional): `page`, `limit`, `search` (nama mounting / no IO / customer / produk), `id_io`.

```json
{
  "data": [
    {
      "id": 812,
      "id_io": 301,
      "nama_mounting": "Mounting 1",
      "id_kertas": 55,
      "nama_kertas": "IVORY 250",
      "ukuran_cetak_panjang_1": 650,
      "ukuran_cetak_lebar_1": 500,
      "ukuran_cetak_bagian_1": 2,
      "ukuran_cetak_isi_1": 4,
      "ukuran_jadi_tinggi": 120,
      "createdAt": "2026-12-20T03:10:00.000Z",
      "io": { "id": 301, "no_io": "IO-0301/12/26", "customer": "PT A", "produk": "Box X" },
      "template_terakhir": { "id": 14, "id_io_mounting": 812, "versi": 1, "status": "rejected", "note_reject": "lem salah" }
    }
  ],
  "total_data": 37,
  "total_page": 4
}
```

`template_terakhir: null` berarti mounting belum pernah dibuatkan template, jadi tampilkan tombol "Buat Template". Jika ada, tampilkan statusnya dan arahkan tombol ke edit / request template tersebut.

### 3.2 List dan detail: `GET /ppic/bomTemplate/:id?`

- **Tanpa `:id`** (list): query `page`, `limit`, `status`, `id_io_mounting`, `id_io`, `perlu_dicek=true`, `search`. Untuk menu approval kabag pakai `status=requested`.
- **Dengan `:id`** (detail): mengembalikan isi lengkap template (`bom_kertas`, `bom_tinta[].tinta_detail`, `bom_corrugated`, `bom_poliban`, `bom_coating`, `bom_lem`, `lain_lain`), plus `io_mounting` (ukuran), `user_create`, `user_approve` dan riwayat `user_action`.

### 3.3 Buat: `POST /ppic/bomTemplate`

Bentuk body sama dengan create BOM sekarang, tetapi tanpa field qty:

```json
{
  "id_io_mounting": 812,
  "bom_kertas": [
    { "id_kertas": 55, "nama_kertas": "IVORY 250", "tipe": "utama", "is_selected": true }
  ],
  "bom_tinta": [
    {
      "warna_tinta": "Cyan",
      "id_jenis_tinta": 1,
      "id_jenis_kertas": 2,
      "id_jenis_warna_tinta": 3,
      "jenis_mesin_cetak": "offset",
      "area_cetak": 40,
      "tinta_detail": [
        { "id_item_tinta": 901, "nama_item_tinta": "Tinta Cyan A", "persentase_tinta": 100 }
      ]
    }
  ],
  "bom_corrugated": [
    { "id_corrugated": 70, "nama_corrugated": "Box 40x30", "isi_per_pack": 500, "tipe": "utama", "is_selected": true }
  ],
  "bom_poliban": [
    { "id_item_poliban": 80, "nama_item_poliban": "Poliban", "item_poliban": "Poliban", "isi_satu_ikat": 100, "lembar_poliban": 1, "tipe": "utama", "is_selected": true }
  ],
  "bom_coating": [
    { "id_coating": 60, "id_brand": 3, "nama_coating": "UV", "nama_brand": "X", "tipe_coating": "depan", "rumus_coating": "UV_WB", "tipe": "utama", "is_selected": true }
  ],
  "bom_lem": [
    { "id_lem": 40, "nama_lem": "Lem PVAC", "rumus_lem": "LOCK_BOTTOM", "tipe": "utama", "is_selected": true }
  ],
  "lain_lain": [
    { "nama_item": "Lakban", "qty": 2 }
  ]
}
```

Nilai yang diterima:

- `rumus_coating`: `UV_WB`, `VARNISH_DOFF`, `NON_COATING` atau kosong (`""` / `null`).
- `rumus_lem`: `LOCK_BOTTOM`, `LEM_SAMPING`, `FOUR_CORNER`, `SAMPING_LOCK_BOTTOM`, `SIX_CORNER`, `UJUNG_LOCK_BOTTOM` atau kosong.
- **Rumus kosong:**
  - Item yang namanya mengandung "NON COATING" / "NON LEM": qty 0 tanpa peringatan. Ini sama dengan modal frontend yang mengosongkan rumus untuk item NON.
  - Item lain dengan rumus kosong boleh disimpan sebagai **draft**, tetapi **request ditolak (400)** sampai rumusnya dipilih. Pesannya menyebut item mana yang belum lengkap.
  - Kasus ini muncul bila isi disalin dari BOM lama. BOM lama memakai rumus coating versi sebelumnya, sehingga `rumus_coating`-nya null. Template harus memakai rumus yang sekarang.
  - Di preview, item seperti ini menghasilkan qty 0 dengan `peringatan` "rumus ... belum dipilih". Tandai item tersebut di form supaya user melengkapinya.
- Poliban yang namanya mengandung "NON POLIBAN": qty 0 tanpa peringatan.
- `persentase_tinta` disimpan maksimal 2 angka di belakang koma, dibulatkan **ke atas** oleh backend (5,543 menjadi 5,55). Total per warna, setelah dibulatkan, tidak boleh lebih dari 100.
- **Sisa persentase di form** (`TambahDetailTintaModal.tsx` dan total di `BOMTintaTab.tsx`) perlu dibulatkan di frontend. JavaScript menghasilkan `100 - (0.6 + 93.86) = 5.540000000000006`. Pakai fungsi ini untuk nilai yang diketik, total, dan sisa:

  ```ts
  // toFixed(6) wajib: tanpa itu 5.540000000000006 naik jadi 5.55 dan totalnya 100,01%
  const bulatKeAtas2 = (n: number) =>
    Math.ceil(Number((n * 100).toFixed(6))) / 100;

  const totalPersentase = bulatKeAtas2(details.reduce((s, d) => s + d.persentase_tinta, 0));
  const remainingPersentase = bulatKeAtas2(100 - totalPersentase);
  // saat submit
  const totalAfter = bulatKeAtas2(currentPersentase + bulatKeAtas2(formData.persentase_tinta));
  ```
- `lain_lain.qty` adalah qty tetap. Nilainya tidak dikali qty pcs, sama seperti sekarang.

Field yang diisi per bagian. Semua `id_*` barang diambil dari `GET /master/barang` dengan filter yang sama seperti modal BOM sekarang. Field yang tidak ada di tabel diabaikan backend.

| bagian | field | sumber / keterangan |
|---|---|---|
| `bom_kertas` | `id_kertas`, `nama_kertas` | master barang `sub_kategori=kertas` |
| | `tipe` | teks, contoh `POKOK` / `DRAFT` |
| | `is_selected` | kertas terpilih (checkbox di tab kertas) |
| `bom_tinta` | `warna_tinta` | warna (kode hex dari color picker) |
| | `id_jenis_warna_tinta` | `GET /master/jenisWarnaTinta` |
| | `id_jenis_tinta` | `GET /master/jenisTinta`; bobotnya dipakai rumus |
| | `id_jenis_kertas` | `GET /master/jenisKertas`; bobotnya dipakai rumus |
| | `jenis_mesin_cetak` | `offset` atau lainnya (non-offset dikali 1,5) |
| | `area_cetak` | persen area cetak, harus > 0 |
| `bom_tinta[].tinta_detail` | `id_item_tinta`, `nama_item_tinta` | master barang `kategori=Tinta` |
| | `persentase_tinta` | persen dari qty tinta; total per warna ≤ 100 |
| `bom_corrugated` | `id_corrugated`, `nama_corrugated` | master barang `kategori=CORRUGATED` / `CASSING` |
| | `isi_per_pack` | pcs per box, harus > 0 |
| | `tipe`, `is_selected` | seperti kertas |
| `bom_poliban` | `id_item_poliban`, `nama_item_poliban` | master barang `kategori=POLIBAN` |
| | `item_poliban` | ikut disalin bila ada |
| | `isi_satu_ikat` | pcs per ikat |
| | `lembar_poliban` | lembar (default 32) |
| | `tipe`, `is_selected` | seperti kertas |
| `bom_coating` | `id_coating`, `nama_coating` | master barang `kategori=COATING` |
| | `id_brand`, `nama_brand` | `GET /master/brand` |
| | `tipe_coating` | `Depan` / `Belakang` |
| | `rumus_coating` | lihat di atas |
| | `tipe`, `is_selected` | seperti kertas |
| `bom_lem` | `id_lem`, `nama_lem` | master barang `kategori=LEM` |
| | `rumus_lem` | lihat di atas |
| | `tipe`, `is_selected` | seperti kertas |
| `lain_lain` | `nama_item` | teks bebas |
| | `qty` | qty tetap |

Ukuran yang dipakai rumus tidak diisi di template. Backend membacanya langsung dari IO mounting setiap kali menghitung: `ukuran_cetak_panjang_1`, `ukuran_cetak_lebar_1`, `ukuran_cetak_bagian_1`, `ukuran_cetak_isi_1` dan `ukuran_jadi_tinggi`.

Jika mounting sudah punya versi yang terbuka, backend menolak dengan 400. Edit versi tersebut.

Komponen `BOMTemplateSelector` yang sekarang menyalin isi dari BOM lain masih bisa dipakai untuk mengisi form template. Kirim saja field di atas; field qty diabaikan.

### 3.4 Edit: `PUT /ppic/bomTemplate/:id`

Bodynya sama dengan create, tanpa `id_io_mounting`. Isi template **diganti seluruhnya** dengan isi yang dikirim.

Response:

```json
{ "msg": "...", "versi_baru": true, "data": { "id": 15, "versi": 2, "status": "draft" } }
```

Jika `versi_baru: true` (template yang diedit berstatus approved), arahkan halaman ke `data.id`, yaitu id versi baru.

### 3.5 Hapus: `DELETE /ppic/bomTemplate/:id`

Hanya untuk status `draft` atau `rejected`.

### 3.6 Approval

| endpoint | body | keterangan |
|---|---|---|
| `PUT /ppic/bomTemplate/request/:id` | - | dari `draft` / `rejected`; ditolak bila coating / lem (selain item NON) belum punya rumus |
| `PUT /ppic/bomTemplate/approve/:id` | - | kabag, dari `requested` |
| `PUT /ppic/bomTemplate/reject/:id` | `{ "note_reject": "..." }` | kabag, dari `requested` |
| `PUT /ppic/bomTemplate/sudahDicek/:id` | `{ "note": "..." }` (opsional) | menghapus tanda perlu dicek |

## 4. Preview hitung BOM: `POST /ppic/bom/preview`

Dipakai di form create / edit JO setiap kali user mengubah mounting terpilih atau qty.

```json
{ "id_io_mounting": 812, "qty": 10000 }
```

`qty` adalah **qty pcs yang sudah final**. Perkalian isi dilakukan frontend, sama seperti `getEffectiveQty()` di `BOMManagementModal`: untuk sumber IO dengan qty override, `qty = override × ukuran_cetak_isi_1`. Backend hanya menerima angka akhirnya.

Response 200:

```json
{
  "data": {
    "template": { "id": 14, "versi": 2, "perlu_dicek": false, "alasan_perlu_dicek": null },
    "mounting": {
      "id": 812, "id_io": 301, "nama_mounting": "Mounting 1",
      "ukuran_cetak_panjang_1": 650, "ukuran_cetak_lebar_1": 500,
      "ukuran_cetak_bagian_1": 2, "ukuran_cetak_isi_1": 4, "ukuran_jadi_tinggi": 120
    },
    "qty": 10000,
    "hasil": {
      "bom_kertas": [{ "id_kertas": 55, "nama_kertas": "IVORY 250", "tipe": "utama", "is_selected": true, "qty_lembar_plano": 1250 }],
      "bom_tinta": [{ "warna_tinta": "Cyan", "...": "...", "qty_tinta": 0.341, "tinta_detail": [{ "nama_item_tinta": "Tinta Cyan A", "persentase_tinta": 100, "qty_tinta_detail": 0.341 }] }],
      "bom_corrugated": [{ "nama_corrugated": "Box 40x30", "isi_per_pack": 500, "qty_corrugated": 20 }],
      "bom_poliban": [{ "nama_item_poliban": "Poliban", "qty_poliban": 100 }],
      "bom_coating": [{ "nama_coating": "UV", "rumus_coating": "UV_WB", "qty_coating": 0.8125, "uv_wb": 0.8125, "varnish_doff": 0 }],
      "bom_lem": [{ "nama_lem": "Lem PVAC", "rumus_lem": "LOCK_BOTTOM", "qty_konstanta": 1.2, "qty_lem": 3.2 }],
      "lain_lain": [{ "nama_item": "Lakban", "qty": 2 }]
    },
    "peringatan": []
  }
}
```

- **`peringatan`**: daftar teks, misalnya ukuran mounting kosong sehingga qty jadi 0, atau jenis tinta tidak ada di master. Tampilkan bila tidak kosong.
- **`template.perlu_dicek: true`**: tampilkan `alasan_perlu_dicek` sebagai peringatan.
- **404**: mounting belum punya template approved. Tampilkan info "Template BOM belum di-approve". Untuk saat ini JO tetap boleh dibuat (lihat bagian 5).
- **Simpan `data.template.id`** untuk dikirim sebagai `id_bom_template` saat create / update JO.

Tampilan hasil preview bisa memakai komponen tabel yang sama dengan tab BOM (read-only).

## 5. Create JO: `POST /ppic/jo` dan `POST /ppic/joKanban`

Tambahkan dua field di body (untuk JO kanban, di setiap item `job_orders[]`):

| field | wajib | keterangan |
|---|---|---|
| `qty_bom` | ya, agar BOM otomatis dibuat | qty pcs untuk BOM, sama dengan `qty` yang dikirim ke preview |
| `id_bom_template` | disarankan | `data.template.id` dari preview |

- Mounting yang dipakai adalah `jo_mounting` dengan `is_selected: true`.
- Jika `id_bom_template` dikirim tetapi template mounting sudah berganti versi setelah preview, backend menolak dengan **409** ("lakukan preview ulang"). Panggil preview lagi lalu tampilkan hasil barunya.
- JO dengan `tipe_jo = "JO KANBAN"` tidak membuat BOM, sama seperti sekarang.

Response create JO punya field tambahan `bom` (untuk kanban: `data[i].bom`):

```json
// BOM otomatis dibuat
"bom": { "dibuat": true, "id_bom": 120, "no_bom": "BM-0120/12/26", "template": { "id": 14, "versi": 2 }, "qty": 10000, "peringatan": [] }

// tanpa template approved atau tanpa qty_bom: memakai alur lama
"bom": { "dibuat": false, "alasan": "Mounting Mounting 1 belum punya template BOM yang approved", "bom_lama": { "id_bom": null, "id_bom_ppic": null } }
```

Bila `dibuat: false`, tampilkan `alasan` sebagai info. Alur lama (menautkan BOM manual IO/SO yang belum punya JO) tetap berjalan.

> **Nanti JO akan ditolak tanpa template.** Jika backend menyalakan `BOM_WAJIB_TEMPLATE=true`, create JO tanpa template approved atau tanpa `qty_bom` akan ditolak (400) dengan pesan `alasan` di atas. Create BOM manual (`POST /ppic/bom`) juga ikut ditolak. Siapkan agar form JO menampilkan pesan error tersebut.

## 6. Update JO: `PUT /ppic/jo/:id`

Tambahkan `qty_bom` (dan `id_bom_template` dari preview) ke body update JO. Lakukan preview dulu bila user mengubah qty atau mounting terpilih. Jika `qty_bom` tidak dikirim, backend memakai qty pcs BOM sebelumnya.

Response update JO punya field `bom`:

| isi `bom` | arti | yang ditampilkan |
|---|---|---|
| `{ "diubah": true, "id_bom", "no_bom", "versi_sebelumnya": 1, "template": { "versi": 2 }, "qty", "peringatan" }` | BOM dihitung ulang (mungkin dengan versi template baru) | info "BOM dihitung ulang, mohon cek kembali" + tombol ke detail BOM |
| `{ "diubah": true, "dibuat": true, ... }` | JO belum punya BOM, sekarang dibuat | info BOM dibuat |
| `{ "diubah": false, "alasan": "BOM PPIC BP-0012/12/26 sudah dibuat, BOM tidak dihitung ulang" }` | BOM tidak diubah | **peringatan**, user perlu menyesuaikan BOM PPIC manual |
| `{ "diubah": false, "alasan": "JO memakai BOM manual BM-..." }` / alasan lain | BOM tidak diubah | info |

## 7. Data BOM (GET `/ppic/bom`)

BOM sekarang punya field tambahan:

- **`sumber`**: `manual` (dibuat di menu BOM) atau `jo` (otomatis dari JO).
- **`id_bom_template`, `versi_template`**: template yang dipakai.
- **`qty_pcs`**: qty pcs yang dipakai menghitung.

Tampilkan `sumber` dan `versi_template` di list atau detail BOM. BOM `sumber = jo` tidak bisa diedit, di-request, di-approve atau di-reject lewat menu BOM; backend menolaknya dengan 400. Perubahan BOM dilakukan lewat update JO: qty dan mounting JO dipakai untuk menghitung ulang BOM dengan template terbaru.

Filter `status_proses` di `GET /ppic/bom` sebelumnya error (500). Sekarang sudah diperbaiki.

## 8. Perbedaan rumus backend dengan frontend (mohon dikonfirmasi)

Rumus backend disalin dari kode frontend sekarang. Untuk memastikan hasilnya sama, backend dicoba pada 60 BOM terakhir di DB dev:

- 43 BOM hasilnya sama persis.
- 16 BOM berbeda hanya di tinta (lihat 8.5).
- 1 BOM selisih 1 gram tinta.

Bagian di bawah ini berisi hal-hal yang **tidak dibuat persis sama** dengan frontend, atau yang perilakunya di frontend terlihat seperti bug. Mohon tim frontend menjawab di setiap poin: **disengaja** atau **bug**. Jika disengaja, backend akan disamakan dengan frontend.

### 8.1 Qty tinta selalu dihitung untuk 10.000 pcs: **diubah di backend**

- **Frontend:** di `BOMManagementModal.tsx` (sekitar baris 856), `<BOMTintaTab>` dipanggil **tanpa prop `poQty`**. Di `BOMTintaTab.tsx` prop itu punya default `poQty = 10000`. Akibatnya `qty_tinta` selalu dihitung untuk 10.000 pcs, apa pun qty BOM-nya. Tab lain (kertas, corrugated, poliban, coating, lem) memakai qty yang sebenarnya.
- **Bukti di data:**
  - BM-0099/08/26: qty 8.000, tinta di DB 0,245. Itu hasil untuk 10.000 pcs; untuk 8.000 pcs seharusnya 0,196.
  - BM-0098/07/26 dan BM-0097/07/26: qty 5.000, tinta dihitung untuk 10.000.
  - Setelah tinta dihitung ulang dengan qty 10.000, BOM yang cocok naik dari 16 menjadi 43.
- **Backend:** memakai qty pcs yang sebenarnya.
- **Pertanyaan:** apakah tinta memang sengaja selalu 10.000 pcs? Jika bug, perbaikannya cukup menambahkan `poQty={poQty}` pada `<BOMTintaTab>`.

### 8.2 Ukuran mounting kosong: frontend memakai qty lama, backend memberi 0 + peringatan

- **Frontend:** di `recalculateAllQuantities`, jika `ukuran_cetak_bagian_1`/`isi_1` kosong (kertas), `isi_per_pack` kosong (corrugated), `isi_satu_ikat`/`lembar_poliban` kosong (poliban), `ukuran_cetak_panjang_1`/`lebar_1` kosong (coating) atau `ukuran_jadi_tinggi` kosong (lem), item **dikembalikan apa adanya**. Qty lama tetap tersimpan walaupun mounting atau qty sudah berubah.
- **Backend:** template tidak menyimpan qty, jadi tidak ada qty lama. Backend memberi qty **0** dan menambahkan teks di `peringatan`.
- **Pertanyaan:** apakah mempertahankan qty lama memang disengaja? Atau seharusnya 0 / ditolak? Backend juga bisa menolak preview dan pembuatan BOM bila ukuran mounting kosong, kalau itu yang diinginkan.

### 8.3 Pembulatan poliban tidak konsisten di frontend

- **Frontend** memakai dua cara:
  - `useEffect` di `BOMPolibatTab.tsx` dan `TambahPolibanModal.tsx`: `Number(x.toFixed(2))`, dibulatkan **ke terdekat**. Contoh: 1,384 menjadi 1,38.
  - `handleUpdate` di `BOMPolibatTab.tsx` (saat isi satu ikat / lembar diubah): `Math.ceil(x * 100) / 100`, dibulatkan **ke atas**. Contoh: 1,384 menjadi 1,39.
- **Backend:** memakai `toFixed(2)` (ke terdekat), sama dengan `recalculateAllQuantities`.
- **Pertanyaan:** poliban seharusnya dibulatkan ke terdekat atau ke atas?

### 8.4 Nilai yang dikirim untuk `qty` / `qty_bom`

Bagian ini bukan perubahan rumus, tetapi perlu disepakati. `getEffectiveQty()` mengalikan qty override dengan `ukuran_cetak_isi_1` **hanya bila sumbernya IO**. Untuk sumber SO dipakai `po_qty` apa adanya.

Backend **tidak** mengalikan apa pun; `qty` / `qty_bom` dianggap sudah final. Kirim angka yang sama dengan hasil `getEffectiveQty()` sekarang.

- **Pertanyaan:** apakah perbedaan IO dan SO ini memang disengaja?

### 8.5 BOM lama dengan qty tinta 0

Ada 16 BOM (Mei 2026 ke bawah, contohnya BM-0091 s/d BM-0096/05/26) yang tersimpan dengan `qty_tinta = 0`. Dengan master bobot sekarang, hasilnya 0,17 dst. Kemungkinan saat itu bobot di master jenis kertas / tinta masih 0, atau tab tinta belum menghitung saat BOM disimpan.

- **Pertanyaan:** apakah ada perubahan di tab tinta sekitar Mei 2026 yang menjelaskan ini? Backend tidak perlu diubah untuk poin ini.

### 8.6 Hanya ukuran cetak 1 yang dipakai

Kertas, tinta dan coating hanya memakai `ukuran_cetak_*_1`. Bila mounting punya ukuran cetak B (`ukuran_cetak_panjang_2` / `lebar_2`), qty-nya tidak ikut dihitung. Backend mengikuti frontend.

- **Pertanyaan:** apakah ukuran cetak B memang tidak perlu dihitung di BOM?

### 8.7 Sama dengan frontend (tidak perlu dikonfirmasi)

- **Kertas, corrugated, coating (UV_WB / VARNISH_DOFF), lem (6 rumus), tinta detail:** rumusnya sama persis.
- **Lain-lain:** qty tetap dari template, tidak dikali qty pcs.
- **Bobot master tidak ditemukan:** dianggap 1, sama dengan `getBobotKertas` / `getBobotTinta`. Backend hanya menambahkan `peringatan`.
- **Field qty:** semua field qty di tab BOM (kecuali lain-lain) memang `readOnly` di frontend. Jadi tidak ada input qty manual yang hilang karena perhitungan dipindah ke backend.

## 9. Rumus yang dipakai backend

Rumus disalin dari frontend sekarang (`recalculateAllQuantities` dan tab BOM). `qty` = qty pcs, `isi` = `ukuran_cetak_isi_1`, `bagian` = `ukuran_cetak_bagian_1`, `p` / `l` = `ukuran_cetak_panjang_1` / `ukuran_cetak_lebar_1` (mm).

| item | rumus |
|---|---|
| kertas | `ceil(qty / bagian / isi)` |
| tinta | `A = (qty / isi) × (area_cetak/100) × (p/1000) × (l/1000)`; `qty_tinta = round(A × bobot kertas × bobot tinta × M × T) / 1000`, M = 1 (offset) / 1.5, T = 1.2 (<10) / 1.1 (10–50) / 1.05 |
| tinta detail | `qty_tinta × persentase / 100` |
| corrugated | `ceil(qty / isi_per_pack)` |
| poliban | `qty / isi_satu_ikat / lembar_poliban` (2 desimal) |
| coating UV_WB | `((p × l / 1.000.000) × qty / isi) / 1000` |
| coating VARNISH_DOFF | `(qty / isi) / 3500` |
| lem | `faktor × 0.0001 × qty`, k = `ukuran_jadi_tinggi / 100`; LOCK_BOTTOM / SAMPING_LOCK_BOTTOM / UJUNG_LOCK_BOTTOM = k+2, LEM_SAMPING = k, FOUR_CORNER = 4k, SIX_CORNER = 6k |
| lain-lain | qty tetap dari template |
