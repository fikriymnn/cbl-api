# Frontend: Approval Inspeksi Final & Reject Incoming Barang Jadi

Dokumen ini untuk tim frontend QC dan Finish Good. Isinya perubahan alur inspeksi final (FI):

- hasil kerja QC **tidak langsung** masuk ke incoming barang jadi (FG), tapi **menunggu approval atasan** dulu;
- atasan bisa **approve** atau **reject**. Kalau di-reject, tiket kembali ke QC dan **isinya bisa diedit**;
- kalau FG **me-reject** incoming barang jadi, tiket FI **kembali ke QC** untuk dikerjakan ulang (sebelumnya kembali ke produksi);
- setiap langkah dicatat di **histori**: siapa, kapan, aksinya, dan catatannya.

---

## 1. Konsep

### 1.1 Alur

```text
          ┌──────────────── reject atasan ────────────────┐
          ▼                                               │
  [incoming] ──QC submit──▶ [approval] ──approve atasan──▶ [history]
      ▲                                                   │
      │                                                   │ bisa kirim → incoming barang jadi BARU
      │                                                   ▼
      └────────────────── reject FG ─────────────── [FG: progress]
```

| Langkah | Endpoint | `bagian_tiket` sesudahnya | `status_approval` sesudahnya |
|---|---|---|---|
| QC submit / revisi | `PUT /qc/cs/inspeksiFinal/:id` | `approval` | `waiting` |
| Atasan approve | `PUT /qc/cs/inspeksiFinal/approve/:id` | `history` | `approved` |
| Atasan reject | `PUT /qc/cs/inspeksiFinal/reject/:id` | `incoming` | `rejected` |
| FG reject | `PUT /fg/incomingBarangJadi/reject/:id` | `incoming` | `rejected fg` |

Saat **atasan approve**:

| Hasil inspeksi (`status`) | Yang terjadi |
|---|---|
| `bisa kirim` | Incoming barang jadi **baru** dibuat (qty = `quantity_kirim_fg`), JO done selesai |
| `tidak bisa di kirim` | JO dikembalikan ke produksi (reject qc), tidak ada incoming barang jadi |

### 1.2 Data FI tetap sama, data FG selalu baru

- **FI tidak dibuat ulang.** Saat di-reject (oleh atasan maupun FG), data FI yang sama dibuka lagi, lengkap dengan point dan sub yang sudah diisi. QC cukup mengedit lalu submit lagi.
- **FG dibuat baru di setiap approve** dengan hasil `bisa kirim`. Incoming barang jadi lama yang di-reject tetap ada dengan status `rejected`.

Contoh FI #120 yang di-reject FG lalu dikerjakan ulang:

| Urutan | FI #120 | Incoming barang jadi |
|---|---|---|
| 1. QC submit | `approval` / `waiting` | - |
| 2. Atasan approve | `history` / `approved` | **#50** dibuat |
| 3. FG reject #50 | `incoming` / `rejected fg` | #50 → `rejected` |
| 4. QC revisi + submit | `approval` / `waiting` | - |
| 5. Atasan approve | `history` / `approved` | **#51** dibuat |

Jadi satu FI bisa punya beberapa incoming barang jadi (`id_final_inspeksi` sama). Untuk status FG terkini, pakai yang **terbaru**.

### 1.3 Nilai `status_approval`

| Nilai | Label yang disarankan | Muncul di tab |
|---|---|---|
| `null` | **Baru** (belum dikerjakan). Di tab history: data lama sebelum alur approval, tampilkan `-` | Incoming / History |
| `waiting` | Menunggu approval | Approval |
| `approved` | Disetujui | History |
| `rejected` | **Revisi**: ditolak atasan | Incoming |
| `rejected fg` | **Revisi**: ditolak FG | Incoming |

`status_fg` tetap dipakai seperti sekarang: `""` (menunggu FG), `approved`, `rejected`. Setelah approve atasan yang membuat incoming barang jadi baru, `status_fg` kembali `""`.

---

## 2. Layar QC

### 2.1 Tab

| Tab | Query |
|---|---|
| Incoming (baru + revisi) | `bagian_tiket=incoming` |
| **Approval (baru)** | `bagian_tiket=approval` |
| History | `bagian_tiket=history` |

Untuk memisahkan tiket revisi dari tiket baru di tab Incoming, tambahkan `status_approval=rejected` atau `status_approval=rejected fg`. Bisa juga cukup menampilkan badge dari `status_approval`.

### 2.2 Tiket revisi

Untuk tiket dengan `status_approval` = `rejected` / `rejected fg`:

- tampilkan badge **Revisi** dan **alasan reject**, yaitu `note` dari item `history` terakhir dengan `aksi` = `reject` / `reject fg`, beserta nama user dan waktunya;
- form dibuka **terisi data sebelumnya** (dari `GET /qc/cs/inspeksiFinal/:id`), lalu QC mengedit dan submit seperti biasa;
- `GET /qc/cs/inspeksiFinal/start/:id` **tidak perlu** dipanggil lagi. Kalau dipanggil, `waktu_mulai` direset ke waktu sekarang.

### 2.3 Tiket di tab Approval dan History

- **Tidak bisa diedit.** Sembunyikan tombol simpan. Kalau tetap dikirim, backend membalas `400` (bagian 4.1).
- **Tombol Approve dan Reject** hanya untuk tiket `bagian_tiket = approval`, dan hanya untuk user yang berhak (atasan). Hak aksesnya diatur lewat menu/role. Backend menerima approve dari user mana pun yang login.

### 2.4 Histori

Di detail tiket, tampilkan timeline dari `history` (sudah urut dari yang paling lama):

| `aksi` | Label | Isi `note` |
|---|---|---|
| `submit` | Dikerjakan QC | `catatan` inspeksi |
| `approve` | Disetujui atasan | Catatan approve (boleh kosong) |
| `reject` | Ditolak atasan | Alasan reject |
| `reject fg` | Ditolak FG | Catatan dari FG (`note_user`) |

Untuk setiap item tampilkan `user.nama`, `createdAt`, dan `status_inspeksi` (hasil inspeksi saat itu: `bisa kirim` / `tidak bisa di kirim`).

Item `submit` punya `data_snapshot`, yaitu isi inspeksi saat disubmit (bagian 4.4). Ini bisa dipakai untuk tombol **"Lihat isi sebelum revisi"**.

---

## 3. Layar Finish Good (Incoming Barang Jadi)

- **Reject sekarang mengembalikan tiket ke QC**, bukan ke produksi. Sesuaikan teks konfirmasinya, misalnya *"Barang akan dikembalikan ke QC untuk diinspeksi ulang."*
- `note_user` saat reject **sangat disarankan diisi**, karena catatan ini tampil sebagai alasan revisi di layar QC.
- Data yang sudah di-approve atau di-reject tidak bisa diproses lagi (bagian 4.5).
- Barang yang di-reject lalu lolos QC lagi akan muncul sebagai **data incoming baru**. Data lama tetap ada di history dengan status `rejected`.

---

## 4. Endpoint

Semua endpoint wajib login.

### 4.1 QC submit / revisi

`PUT /qc/cs/inspeksiFinal/:id`. Body sama seperti sekarang:

```json
{
  "no_pallet": "P-01",
  "no_packing": "PK-10",
  "qty_packing": 100,
  "quantity_kirim_fg": 1000,
  "status": "bisa kirim",
  "catatan": "OK",
  "no_barcode": "...",
  "lama_pengerjaan": 35,
  "inspeksi_final_point": [{ "id": 11, "hasil": "OK", "qty": "0" }],
  "inspeksi_final_sub": [{ "id": 5 }]
}
```

Response `200`:

```json
{ "msg": "Update Successful" }
```

Yang berubah: setelah berhasil, tiket pindah ke tab **Approval**, tidak langsung ke history, dan **belum** ada data di incoming barang jadi.

Error baru:

| Status | `msg` | Kapan |
|---|---|---|
| `404` | `Data inspeksi final tidak ditemukan` | |
| `400` | `Inspeksi final sedang menunggu approval atasan, tidak bisa diubah` | Tiket di tab Approval |
| `400` | `Inspeksi final sudah selesai, tidak bisa diubah` | Tiket di tab History |

Validasi lama (qty packing, no packing, catatan, status, quantity kirim FG, hasil dan qty reject per point) tetap sama.

### 4.2 Atasan approve

`PUT /qc/cs/inspeksiFinal/approve/:id`

```json
{ "note": "Sudah dicek" }
```

`note` opsional. Response `200`:

```json
{ "msg": "Approve Successful" }
```

Error:

| Status | `msg` | Kapan |
|---|---|---|
| `404` | `Data inspeksi final tidak ditemukan` | |
| `400` | `Inspeksi final tidak sedang menunggu approval` | Tiket tidak di tab Approval, misalnya sudah di-approve/reject user lain |
| `400` | `Data JO done <no_jo> dengan status check qc tidak ditemukan` | Data JO done tidak sesuai |
| `400` | Pesan lain dari proses incoming barang jadi / JO done | Misalnya `Data JO Tidak Ditemukan`, `Data SO Tidak Ditemukan` |

Kalau gagal, tidak ada yang berubah. Tiket tetap di tab Approval.

### 4.3 Atasan reject

`PUT /qc/cs/inspeksiFinal/reject/:id`

```json
{ "note": "No pallet salah, cek ulang qty reject" }
```

`note` **wajib**. Response `200`:

```json
{ "msg": "Reject Successful" }
```

Error:

| Status | `msg` | Kapan |
|---|---|---|
| `400` | `Alasan reject (note) wajib di isi` | `note` kosong atau hanya spasi |
| `404` | `Data inspeksi final tidak ditemukan` | |
| `400` | `Inspeksi final tidak sedang menunggu approval` | |

### 4.4 Ambil data inspeksi final

`GET /qc/cs/inspeksiFinal/:id?`

| Query | Keterangan |
|---|---|
| `status_approval` | **Baru.** `waiting`, `approved`, `rejected`, `rejected fg` |
| `bagian_tiket` | Sekarang ada nilai `approval` |
| `status`, `search`, `start_date`, `end_date`, `page`, `limit` | Sama seperti sekarang |

> Perbaikan: sebelumnya `search` menghapus filter lain (misalnya `bagian_tiket`). Sekarang `search` digabung dengan filter lain.

Response sekarang punya field `status_approval` dan array `history`:

| Mode | `history` | `data_snapshot` |
|---|---|---|
| By id (`/:id`) | Ada | Ada |
| Dengan `page` + `limit` | Ada | Tidak ada (supaya ringan) |
| Tanpa `page` / `limit` | Tidak ada | - |

Contoh (by id):

```json
{
  "data": {
    "id": 120,
    "no_jo": "JO-0012",
    "status": "bisa kirim",
    "bagian_tiket": "incoming",
    "status_approval": "rejected",
    "status_fg": "",
    "inspeksi_final_point": [],
    "inspeksi_final_sub": [],
    "data_inspector": {},
    "history": [
      {
        "id": 1,
        "id_inspeksi_final": 120,
        "aksi": "submit",
        "status_inspeksi": "bisa kirim",
        "note": "OK",
        "id_user": 9,
        "id_incoming_barang_jadi": null,
        "data_snapshot": "{\"id\":120,\"no_pallet\":\"P-01\",\"inspeksi_final_point\":[...],\"inspeksi_final_sub\":[...]}",
        "createdAt": "2026-11-29T03:10:00.000Z",
        "user": { "id": 9, "nama": "Inspector QC" }
      },
      {
        "id": 2,
        "id_inspeksi_final": 120,
        "aksi": "reject",
        "status_inspeksi": "bisa kirim",
        "note": "No pallet salah, cek ulang qty reject",
        "id_user": 4,
        "id_incoming_barang_jadi": null,
        "data_snapshot": null,
        "createdAt": "2026-11-29T04:00:00.000Z",
        "user": { "id": 4, "nama": "Kepala QC" }
      }
    ]
  }
}
```

- `data_snapshot` berupa **string JSON**, jadi baca dengan `JSON.parse`. Isinya data inspeksi final saat submit, beserta `inspeksi_final_point` dan `inspeksi_final_sub`. Nilainya hanya ada di item `submit`.
- `id_incoming_barang_jadi` terisi di item `approve` (incoming yang dibuat) dan `reject fg` (incoming yang di-reject).

### 4.5 FG approve / reject

`PUT /fg/incomingBarangJadi/approve/:id` dan `PUT /fg/incomingBarangJadi/reject/:id`. Body sama seperti sekarang:

```json
{ "note_user": "Kemasan rusak, cek ulang" }
```

> Endpoint ini membalas HTTP `200` **juga saat gagal**. Cek field `success` di body, sama seperti sekarang.

Berhasil:

```json
{ "status_code": 200, "success": true, "message": "reject success" }
```

Gagal (baru):

| `status_code` | `message` | Kapan |
|---|---|---|
| `409` | `Data sudah diapproved sebelumnya` / `Data sudah direjected sebelumnya` | Data sudah diproses (approve **maupun** reject) |
| `400` | `Data inspeksi final tidak ditemukan, tidak bisa dikembalikan ke QC` | Reject: data incoming tidak terhubung ke inspeksi final |
| `404` | `Data Tidak Ditemukan`, `Data Jo Done Tidak Ditemukan`, `Data inspeksi final tidak ditemukan` | |

Sebelumnya, data yang sudah di-reject masih bisa di-approve, dan data bisa di-reject berkali-kali.

---

## 5. Checklist Perubahan Frontend

**QC**

- [ ] Tab baru **Approval** (`bagian_tiket=approval`)
- [ ] Badge dari `status_approval` (bagian 1.3), termasuk badge **Revisi** di tab Incoming
- [ ] Tiket revisi: tampilkan alasan reject terakhir, form terisi data sebelumnya, tanpa memanggil start lagi
- [ ] Tombol **Approve** (catatan opsional) dan **Reject** (alasan wajib) di tab Approval, hanya untuk atasan
- [ ] Sembunyikan tombol simpan untuk tiket di tab Approval dan History
- [ ] Timeline histori di detail tiket, plus opsi lihat snapshot sebelum revisi
- [ ] Ubah pesan sukses submit: tiket menunggu approval, belum masuk FG

**Finish Good**

- [ ] Ubah teks konfirmasi reject: barang kembali ke QC
- [ ] Arahkan user mengisi `note_user` saat reject
- [ ] Tangani `success: false` dengan `status_code` `409` (data sudah diproses)
