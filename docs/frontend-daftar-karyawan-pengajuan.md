# Frontend: Daftar Karyawan di Form Buat Pengajuan

Dokumen ini untuk tim frontend (`cbl-proj`). Isinya perbaikan dropdown **Nama Karyawan** di form Buat Pengajuan pada menu umum (bukan menu HR).

---

## 1. Masalah

Beberapa akun hanya melihat sedikit karyawan di dropdown. Contohnya akun `developer` hanya melihat **Rina** dan **Handri**.

Penyebabnya, semua form di bawah ini selalu mengirim `id_department` milik user yang login ke `GET /hr/karyawan`. Akun developer ada di department 26, yang hanya berisi dua karyawan aktif tersebut.

| Form | File |
|---|---|
| Cuti | `src/components/Tables/PengajuanKeHR/CutiKeHR/BuatCutiKeHR.tsx` |
| Izin | `src/components/Tables/PengajuanKeHR/IzinKeHR/BuatIzinKeHR.tsx` |
| Sakit | `src/components/Tables/PengajuanKeHR/SakitKeHR/BuatSakitKeHR.tsx` |
| Dinas | `src/components/Tables/PengajuanKeHR/DinasKeHR/BuatDinasKeHR.tsx` |
| SPL | `src/components/Tables/PengajuanKeHR/BuatSPLKeHR/BuatSPLKeHR.tsx` (fungsi `getMasterUser`) |
| SP | `src/components/Tables/PengajuanKeHR/SPkeHR/BuatSPKeHR.tsx` (fungsi `getEmployeeList`) |
| Pinjaman | `src/components/Tables/PengajuanKeHR/PinjamanKeHR/BuatPinjamanKeHR.tsx` |
| Promosi | `src/components/Tables/PengajuanKeHR/PengajuanJabatanKeHR copy/Promosi/BuatPromosiHR.tsx` |
| Status Karyawan | `src/components/Tables/PengajuanKeHR/PengajuanJabatanKeHR copy/StatusKaryawan/BuatStatusKaryawan.tsx` |

Masalah kedua sudah diperbaiki di backend. `GET /me` mengembalikan `divisi_bawahan` sebagai string, misalnya `"[2,19,24]"`, dan sebelumnya `GET /hr/karyawan` membalas **error 500** jika string itu dikirim sebagai `divisi_bawahan`. Karena itu supervisor dan section head bisa mendapat dropdown kosong.

> Menu pengajuan HR (`src/components/Tables/HR/PengajuanKeHR/...`) **tidak perlu diubah**. Menu itu tidak memakai filter, jadi HR tetap melihat semua karyawan.

---

## 2. Aturan Baru

Tujuan tiket sekarang memakai **divisi**, bukan department. Jangan kirim `id_department` lagi di form-form di atas.

| User login (dari `GET /me`) | Karyawan di dropdown | Param ke `GET /hr/karyawan` |
|---|---|---|
| `role` = `developer` atau `super admin` | Semua karyawan aktif | `is_active=true` |
| `divisi_bawahan` berisi minimal satu divisi (role apa pun) | Karyawan di divisi bawahannya | `is_active=true&divisi_bawahan=2,19,24` |
| Selain itu, punya divisi (`karyawan.biodata_karyawan[0].id_divisi`) | Karyawan di divisinya sendiri | `is_active=true&id_divisi=13` |
| Tidak punya divisi | Hanya dirinya sendiri | `is_active=true&id_karyawan=<me.id_karyawan>` |

Catatan:

- Sebelumnya `divisi_bawahan` hanya dipakai untuk role yang mengandung `supervisor` / `section head`. Sekarang dipakai untuk **semua role** yang punya `divisi_bawahan`.
- `divisi_bawahan` dari `/me` bisa berupa array atau string JSON (`"[2,19,24]"`). Kosong bisa berupa `null`, `""`, atau `"[]"`.

---

## 3. Perubahan Backend `GET /hr/karyawan`

Param baru dan yang diperbaiki:

| Param | Keterangan |
|---|---|
| `divisi_bawahan` | Sekarang menerima `2,19,24`, `[2,19,24]`, maupun array (`divisi_bawahan[]=2&divisi_bawahan[]=19`). Tidak lagi error 500 |
| `id_divisi` | **Baru.** ID divisi, boleh lebih dari satu: `?id_divisi=11,24`. Nilai tidak valid membalas 400 `id_divisi tidak valid`. Jika dikirim bersama `divisi_bawahan`, hasilnya irisan keduanya |
| `id_karyawan` | **Baru.** Hanya karyawan dengan `userid` tersebut |

Param lama (`is_active`, `id_department`, `tipe_penggajian`, `page`, `limit`, dll.) tidak berubah.

---

## 4. Contoh Implementasi

Supaya kesembilan form memakai aturan yang sama, buat satu helper, misalnya `src/utils/paramsKaryawanPengajuan.ts`:

```ts
const ROLE_LIHAT_SEMUA = ['developer', 'super admin'];

// divisi_bawahan dari /me bisa berupa array atau string JSON "[2,19,24]"
const parseDivisiBawahan = (raw: any): number[] => {
  let value = raw;
  for (let i = 0; i < 5 && typeof value === 'string'; i++) {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(value)) return [];
  return value
    .map((item: any) => Number(item?.id_divisi ?? item))
    .filter((id: number) => Number.isInteger(id) && id > 0);
};

// me = response GET /me
export const paramsKaryawanPengajuan = (me: any) => {
  const params: Record<string, any> = { is_active: true };

  const role = String(me?.role ?? '').toLowerCase().trim();
  if (ROLE_LIHAT_SEMUA.includes(role)) return params;

  const bawahan = parseDivisiBawahan(me?.divisi_bawahan);
  if (bawahan.length) {
    params.divisi_bawahan = bawahan.join(',');
    return params;
  }

  const idDivisi = me?.karyawan?.biodata_karyawan?.[0]?.id_divisi;
  if (idDivisi) {
    params.id_divisi = idDivisi;
    return params;
  }

  // akun tanpa divisi: hanya bisa mengajukan untuk dirinya sendiri
  params.id_karyawan = me?.id_karyawan ?? 0;
  return params;
};
```

Lalu di tiap form, ganti blok yang menyusun `params` (yang berisi `id_department` dan pengecekan `isSupervisorOrSectionHead`) dengan helper ini. Contoh untuk form Izin:

```tsx
// sebelum
getMasterUser(
  res?.data.karyawan.biodata_karyawan[0]?.id_department,
  role,
  divisiBawahan,
);

async function getMasterUser(id: any, role: string, divisiBawahan: any) {
  const params: any = { is_active: true, id_department: id };
  // ... cek isSupervisorOrSectionHead ...
}

// sesudah
getMasterUser(res.data);

async function getMasterUser(me: any) {
  const url = `${import.meta.env.VITE_API_LINK}/hr/karyawan`;
  const params = paramsKaryawanPengajuan(me);
  const res = await axios.get(url, { params, withCredentials: true });
  // ... sisanya tetap
}
```

Khusus **SPL**: hanya `getMasterUser` yang diganti. `buildDepartmentParams` yang dipakai untuk list draft SPL tidak berhubungan dengan dropdown karyawan dan boleh dibiarkan.

---

## 5. Cek Setelah Diubah

Hasil di DB dev dengan aturan di atas:

| Akun | Role | Kondisi | Karyawan di dropdown |
|---|---|---|---|
| developer | developer | – | 133 (semua karyawan aktif) |
| SUTRISNO | supervisor | `divisi_bawahan` = `[11]` | 8 (divisi 11) |
| Dewi | inspector | divisi 13, tanpa bawahan | 8 (divisi 13) |
| tio | section head | tanpa divisi dan tidak terhubung ke data karyawan | 0 |

Akun seperti `tio` memang kosong karena tidak terhubung ke data karyawan. Data karyawannya perlu dilengkapi HR, frontend tidak perlu menangani apa-apa. Sebaiknya tampilkan pesan, misalnya "Data karyawan akun ini belum lengkap, hubungi HR", jika dropdown kosong.

Checklist:

- [ ] Login `developer` → dropdown berisi semua karyawan aktif.
- [ ] Login supervisor/section head yang punya divisi bawahan → hanya karyawan di divisi bawahan, tidak error.
- [ ] Login user biasa → hanya karyawan di divisinya.
- [ ] Menu pengajuan HR tetap menampilkan semua karyawan (tidak diubah).
