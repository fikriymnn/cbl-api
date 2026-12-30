# Frontend: perubahan dari catatan client

Untuk tim frontend (`cbl-proj`). Backend semua poin sudah siap, dan setiap poin bisa dikerjakan terpisah.
Path file dihitung dari `src/components/Tables/`.

| No | Menu | File | Perubahan |
|---|---|---|---|
| 1 | PPIC › BOM PPIC | `PPIC/BOMPPIC/BOMPPICCreate.tsx` | Kolom No JO dan Tgl Kirim |
| 2 | PPIC › JO History | `PPIC/JO/JOHistory.tsx` | Tampilkan No BOM |
| 3 | PPIC › Template BOM | `PPIC/BOM/Modals/TambahDetailTintaModal.tsx`, `PPIC/BOM/Tabs/BOMTintaTab.tsx` | Pembulatan persentase tinta |
| 4 | Purchasing › Pengajuan | `Purchasing/PengajuanPurchase.tsx` | Perbaikan filter |
| 5 | Purchasing › PO Approval | `Purchasing/POApprovalListPage.tsx`, `POApprovalDetailModal.tsx` | PO request finance tetap tampil |
| 6 | Gudang RM › Outstanding PO | `GudangRM/OutstandingPO.tsx` | Kolom Qty JO dan Qty Idle |
| 7 | Gudang RM › Mutasi Barang | `GudangRM/MutasiBarangRM.tsx` | Filter, customer, produk, detail bertahap |
| 8 | User Menu dan HR › Rekap absensi | `UserMenu/PersonalAbsensi.tsx`, `UserMenu/AbsensiDivisi.tsx`, `HR/Rekap/RekapAbsensi.tsx` | Lembur tanpa SPL |

---

## 1. BOM PPIC: kolom No JO dan Tgl Kirim

`GET /ppic/bom` mengirim `no_jo` dan `tgl_kirim` (baru) di level utama setiap baris. Keduanya bisa `null`.

```tsx
<td>{item.no_jo || '-'}</td>
<td>{item.tgl_kirim ? formatDate(item.tgl_kirim) : '-'}</td>
```

- Tambahkan keduanya ke type `BOMPPICItem` (`string | null`), dan `colSpan` baris loading/kosong bertambah 2.
- Jangan memakai `bom_ppic.no_jo` atau `bom_ppic.tgl_kirim_customer`, karena di data lama banyak yang kosong.
- Pencarian No JO sudah jalan lewat kotak pencarian yang ada.

## 2. JO History: No BOM

`GET /ppic/jo` (dengan `page` dan `limit`) mengirim `bom: [{ id, id_jo, no_bom }]`, atau `[]` jika belum ada BOM.
Tampilkan di kolom NOMOR, di bawah No IO:

```tsx
<div>{item.bom?.map((b) => b.no_bom).filter(Boolean).join(', ') || '-'}</div>
```

## 3. Template BOM: pembulatan persentase tinta

Backend membulatkan persentase ke atas, maksimal 2 angka di belakang koma. Total dan sisa di form perlu fungsi yang sama.
Kode dan penjelasannya ada di [frontend-bom-template.md](frontend-bom-template.md), cari `bulatKeAtas2`.

## 4. Pengajuan Purchase: filter

`GET /purchasing/request`

1. **No JO tidak terkirim.** Di `fetchData`, tambahkan `no_jo: noJoFilter.trim() || undefined`, dan panggil `setPage(1)` saat nilainya berubah.
2. **Popup kategori menampilkan data riwayat.** Di `fetchDetail` (`RekapDetailModal`), tambahkan `status: 'incoming'`.
3. **Jumlah halaman tidak kembali saat hasil kosong.** Di `fetchData` dan `fetchDetail`, pakai `setTotalPages(res.data.total_page || 1)`.

## 5. PO Approval: PO request finance tetap tampil

Setelah disetujui kabag, PO hilang dari halaman kabag sampai finance menyetujui. Tampilkan di tab **Riwayat** halaman kabag.
`status_tiket` sekarang menerima beberapa nilai dipisah koma, untuk PO biasa dan PO Booking.

```ts
// POApprovalListPage.tsx (halaman Finance memakai komponen yang sama)
const ROLE_HISTORY_TIKET: Record<ApprovalRole, string> = {
  kabag: 'history,request finance',
  finance: 'history',
};
const statusTiket: string =
  ticketTab === 'incoming' ? ROLE_STATUS_TIKET[role] : ROLE_HISTORY_TIKET[role];
```

**Wajib:** sembunyikan tombol Tolak/Setujui di detail Riwayat PO biasa. Backend sekarang menolak (HTTP 400, isi `message`)
jika status PO tidak sesuai.

- `POApprovalListPage.tsx`: kirim `role={ticketTab === 'incoming' ? role : undefined}` ke `POApprovalDetailModal`, sama seperti PO Booking.
- `POApprovalDetailModal.tsx`: tampilkan kedua tombol hanya jika `role` ada.

## 6. Outstanding PO: Qty JO dan Qty Idle

Field sudah ada di `items_jo` pada `GET /purchasing/purchaseOrder` dan `GET /purchasing/purchaseOrder/:id`.

| Kolom | Field | Arti |
|---|---|---|
| Qty JO | `qty_bom` | Kebutuhan bahan JO |
| Qty Idle | `qty_lebih` | `qty_po + qty_booking - qty_bom`, minimal 0 |

- Urutan kolom: Tipe, **Qty JO**, Qty PO, **Qty Idle**, Qty Terkirim, Sisa. Semua memakai satuan PO.
- Hanya untuk PO biasa (`!isBooking`). Isi `null` di `normalizeBookingItem`.
- **Jangan memakai `items_jo.qty_idle`.** Itu idle yang sudah datang dan disetujui QC, jadi 0 selama barang belum datang.

Contoh: Qty JO 125 dan Qty PO 500, maka Qty Idle 375.

**Filter `status_po`** (`progress` untuk Outstanding, `done` untuk Riwayat), berlaku untuk `purchaseOrder` dan `purchaseOrderBooking`:

| Request | Hasil |
|---|---|
| `GET /purchasing/purchaseOrder/:id?status_po=...` | `items_jo` hanya item berstatus itu (`items` di PO Booking) |
| List dengan `page` + `limit` | PO yang punya minimal satu item berstatus itu. PO yang sebagian datang muncul di kedua tab |
| List tanpa `page` + `limit` (Monitoring PO) | Tetap status header PO, tidak berubah |

- PO yang dibatalkan tidak muncul di kedua tab. PO yang sedang menunggu cancel hanya muncul di Riwayat, jika ada item yang sudah selesai.
- Outstanding Stock (`GET /rm/outstandingStock`): `status=incoming` untuk Outstanding, `status_ticket=history` untuk Riwayat. **Wajib:** di `GudangRM/OutstandingStock.tsx` ganti param `status_tiket` menjadi `status_ticket`. Ejaan `status_tiket` diabaikan backend, sehingga Riwayat menampilkan semua data.

## 7. Mutasi Barang RM

Layar lama tetap jalan. Semua param di bawah opsional dan bisa digabung.

**Filter**, untuk `GET /rm/mutasiBarang` (Log Mutasi) dan `GET /rm/mutasiBarangByItem` (Per Item):

| Param | Keterangan |
|---|---|
| `search` | Kode/nama barang, no JO, customer, atau produk |
| `customer`, `produk` | Cocok sebagian |
| `start_date` + `end_date` | Harus berpasangan, `YYYY-MM-DD` |
| `type_mutasi` | `masuk` / `keluar` |
| `sumber_mutasi` | `normal`, `idle`, `po booking`, `stock opname`, `adjust stock gudang stock`, `adjust stock gudang booking` |

Kembalikan `page` ke 1 saat filter berubah.

**Kolom baru:** `customer` dan `produk` (`string | null`) ada di setiap baris mutasi. Nilainya `null` jika mutasi tidak terkait JO, tampilkan `-`.

**Tab Per Item, ambil detail saat baris dibuka** supaya tidak berat:

1. List barang: `GET /rm/mutasiBarangByItem?page=1&limit=10&with_detail=false`. `data_mutasi` kosong, jumlah barisnya ada di `jumlah_mutasi`.
2. Detail: `GET /rm/mutasiBarang?id_item=14&page=1&limit=10`, ditambah filter yang sedang aktif. Buang detail yang tersimpan saat filter berubah.

## 8. Rekap absensi: lembur tanpa SPL disamakan dengan HR

Layar user masih mencari `status_lembur === 'Lembur'`, padahal lembur tanpa SPL berstatus `"Tidak Lembur"`, jadi hampir selalu 0.
HR sudah memakai `src/utils/hr/lemburSpl.ts`.

**a. `PersonalAbsensi.tsx`:** ganti isi `calculateOvertimeHours` dengan util HR, lalu tampilkan jam dan hari.

```tsx
const r = hitungLemburSpl(absensiData);
return {
  lemburDenganSPL: r.lemburDenganSPL.toFixed(1),
  lemburTanpaSPL: r.lemburTanpaSPL.toFixed(0),
  lemburLiburDenganSPL: r.lemburLiburDenganSPL.toFixed(1),
  lemburLiburTanpaSPL: r.lemburLiburTanpaSPL.toFixed(0),
  lemburTanpaSPLJam: r.lemburTanpaSPLJam.toFixed(1), // baru
  lemburLiburTanpaSPLJam: r.lemburLiburTanpaSPLJam.toFixed(1), // baru
};
```

Di `overtimeChartData`, pakai kedua field `...Jam` supaya jam dan hari tidak tercampur.

**b. `AbsensiDivisi.tsx`:** tambahkan kartu dan kolom "Lembur Tanpa SPL" seperti di `RekapAbsensi.tsx`. Pakai field dari backend berikut,
yang ada di setiap karyawan pada `/hr/absensiRekap` dan `/hr/absensiRekapPeriode`:

- `jam_lembur_biasa_tanpa_spl`, `jumlah_hari_lembur_biasa_tanpa_spl`
- `jam_lembur_libur_tanpa_spl`, `jumlah_hari_lembur_libur_tanpa_spl`

Jumlahkan juga keempatnya di penggabungan data beberapa bulan (sekitar baris 469). Kalau terlewat, yang tampil hanya bulan pertama.

**c. `RekapAbsensi.tsx` (HR):** untuk rentang lebih dari 1 bulan dengan department dipilih, angkanya sekarang 0 karena data harian
tidak dikirim. Pakai keempat field di atas dan jumlahkan di penggabungan bulan (sekitar baris 495). Rincian per hari tetap hanya
untuk rentang 1 bulan.

Angka ini hanya informasi, jangan ditambahkan ke Total Jam Lembur.
