# Frontend: Bulk Cancel Tiket Jadwal Produksi

Endpoint baru untuk membatalkan beberapa tiket jadwal produksi sekaligus. Hasil per tiket sama dengan cancel satuan (`DELETE /ppic/jadwalProduksi/cancel/:id`), yang tetap ada dan tidak berubah.

## Endpoint

`DELETE /ppic/jadwalProduksi/cancel`

```json
{
  "ids": [161, 163, 140],
  "note_cancel": "JO dibatalkan customer"
}
```

- `ids` wajib berupa array id tiket (`tiket_jadwal_produksi.id`), minimal satu. Id ganda diabaikan.
- `note_cancel` opsional, dan disimpan sama untuk semua tiket.
- Body dikirim pada request `DELETE`. Di axios: `axios.delete(url, { data: { ids, note_cancel } })`.

## Yang terjadi pada tiap tiket

- `status_tiket` menjadi `canceled`, `note_cancel` dan `tgl_cancel` terisi.
- Jadwal per jam tiket dihapus.
- Kalau tiket berstatus `history`, jadwal di `jadwal_produksi` untuk `no_jo` tiket itu ikut dihapus.

## Semua atau tidak sama sekali

Kalau ada satu tiket yang tidak memenuhi syarat, **tidak ada tiket yang dibatalkan**. Tampilkan `msg` dan daftar di `data`, lalu biarkan user memperbaiki pilihannya.

| Kasus | HTTP | `msg` | `data` |
|---|---|---|---|
| Berhasil | 200 | `cancel success` (di field `message`) | `jumlah`: banyaknya tiket yang dibatalkan |
| `ids` kosong / bukan array | 400 | `ids wajib berupa array dan tidak boleh kosong` | - |
| Ada id yang bukan angka | 400 | `ids tidak valid` | `ids` yang dikirim |
| Ada id yang tidak ada | 404 | `ada tiket yang tidak ditemukan` | Daftar id yang tidak ditemukan |
| Ada tiket yang sudah `canceled` | 400 | `ada tiket yang sudah di cancel` | `[{ id, no_jo, status_tiket }]` |

Response berhasil:

```json
{ "status_code": 200, "message": "cancel success", "jumlah": 3 }
```

Saran tampilan: sediakan checkbox di daftar tiket, sembunyikan atau nonaktifkan checkbox untuk tiket yang sudah `canceled`, dan minta konfirmasi sebelum mengirim, karena cancel tidak bisa dibatalkan.
