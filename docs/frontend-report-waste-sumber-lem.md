# Frontend: Sumber Baru Report Waste QC (Inspeksi Lem)

Dokumen ini untuk tim frontend QC yang mengerjakan halaman **Report Waste** dan tampilan waste di **monitoring JO**.

Report waste sekarang mengambil satu sumber tambahan, yaitu **inspeksi lem periode**, khusus defect yang hasil pengecekannya **not ok**. Endpoint, parameter, dan bentuk response **tidak berubah**. Yang berubah hanya isi datanya, ditambah satu nilai `temuan` baru: **`periode_lem`**.

---

## 1. Endpoint yang terdampak

| Endpoint | Body | Perubahan |
|---|---|---|
| `POST /reportWaste` | `start_date`, `end_date` | Waste lem ikut terhitung |
| `POST /reportWasteByJo` | `no_jo`, `id_jo` | Waste lem ikut terhitung |
| Monitoring JO (`GET /ppic/joMonitoringKurangQty`) | – | Memakai `reportWasteByJo`, jadi waste lem juga ikut muncul |

---

## 2. Daftar sumber data report waste

| Sumber | Nilai `temuan` | Nilai waste |
|---|---|---|
| Inspeksi barang rusak (sortir RS) | `sortir_RS` | `jumlah_defect` |
| Inspeksi sampling rabut | `sampling_rabut` | `hasil` |
| Inspeksi ampar lem | `ampar_lem` | `hasil` |
| **Inspeksi lem periode (baru)** | **`periode_lem`** | **`jumlah_defect`, hanya defect dengan hasil `not ok`** |
| Waste LKH produksi (input operator) | `helper` | `total_qty` |

Data inspeksi lem diambil dari inspeksi yang sudah selesai (status `history`). Filter tanggal memakai tanggal dibuatnya inspeksi, sama seperti sumber inspeksi lainnya.

Seperti sumber lain, defect lem hanya terhitung kalau **kodenya terdaftar di master waste–kendala**.

---

## 3. Di mana `periode_lem` muncul

### 3.1 `defectsByKategori` (di `dataWasteByJo[]` dan `dataWasteByJoReplace[]`)

Key di dalam `data` per kategori adalah nilai `temuan`. Sekarang bisa muncul key **`periode_lem`**:

```json
"defectsByKategori": {
  "LEM": {
    "total_defect": 150,
    "data": {
      "ampar_lem": [
        { "inspektor": "Budi", "wastes": [{ "kode_waste": "L01", "waste_desc": "Lem tidak rekat", "total_defect": 50 }] }
      ],
      "periode_lem": [
        { "inspektor": "Sari", "wastes": [{ "kode_waste": "L01", "waste_desc": "Lem tidak rekat", "total_defect": 100 }] }
      ]
    }
  }
}
```

Kalau frontend menampilkan key ini dengan label, misalnya lewat mapping seperti `{ sortir_RS: "Sortir RS", sampling_rabut: "Sampling Rabut", ampar_lem: "Ampar Lem" }`, **tambahkan label untuk `periode_lem`**, misalnya `"Inspeksi Lem"`. Tanpa label, key-nya bisa tampil mentah atau tidak tampil sama sekali.

### 3.2 `operator_inspektor[]`

Di `dataWasteByJo[].defects[].operator_inspektor[]`, `dataWasteByJoReplace[].defects[].operator_inspektor[]`, dan `dataByKategori.dataKendala[].jo[].mesin[].operator_inspektor[]`, field `temuan` bisa bernilai `periode_lem`:

```json
{
  "mesin": "LEM 02",
  "temuan": "periode_lem",
  "operator": "Andi",
  "inspektor": "Sari",
  "calculated_defect": 100,
  "kode_waste": "L01",
  "masalah": "Lem tidak rekat",
  "kode_lkh": "K12",
  "masalah_lkh": "Setting mesin"
}
```

### 3.3 `mesin` dan `operator` terisi

Untuk `periode_lem`, `mesin` dan `operator` **terisi** dari data inspeksi lem. Pada sumber inspeksi lain kedua field ini biasanya kosong. Akibatnya:

- di `dataByKategori.dataKendala[].jo[].mesin[]`, waste lem muncul di bawah nama mesinnya, bukan di `"No Machine"`;
- di `dataByKategori.dataKendalaMesin[]`, waste lem dengan kategori kendala `Mesin` ikut terhitung per mesin.

---

## 4. Dampak ke angka

- Total waste di semua output (`dataWasteAll`, `dataWasteAllReplace`, `dataWasteByJo`, `dataWasteByJoReplace`, `dataByKategori`) bisa **naik** dibanding sebelumnya karena ada sumber tambahan.
- JO yang sebelumnya tidak punya waste bisa muncul kalau punya defect lem not ok.
- Kode waste lem umumnya berawalan `L`, jadi biasanya masuk kategori **LEM** di `defectsByKategori`.

---

## 5. Checklist Perubahan Frontend

- [ ] Tambahkan label untuk `temuan` = `periode_lem` (misalnya "Inspeksi Lem") di semua tempat yang memetakan nilai `temuan`
- [ ] Pastikan tampilan `defectsByKategori` tidak hanya mengenal key `sortir_RS`, `sampling_rabut`, dan `ampar_lem`
- [ ] Cek tampilan per mesin di `dataByKategori`, karena waste lem sekarang muncul dengan nama mesin
- [ ] Cek tampilan waste di monitoring JO
- [ ] (Opsional) Tambahkan filter atau legend per sumber `temuan` kalau user perlu membedakan asal waste
