const { Op } = require("sequelize");
const MasterDivisi = require("../model/masterData/hr/masterDivisiModel");
const {
  parseIdList,
  batasiKeDivisiBawahan,
} = require("./targetDivisiFunction");

// Filter divisi untuk endpoint rekap (?id_divisi=11,24, ?divisi_bawahan=true).
// Hasil:
// - { error }          : id_divisi tidak valid
// - { kosong: true }   : divisi_bawahan=true tapi user tidak punya bawahan
// - { whereIdDivisi }  : kondisi untuk kolom id_divisi. Tanpa filter, hanya
//                        tiket yang sudah punya divisi (tiket department diabaikan)
const filterDivisiRekap = async (req) => {
  const { id_divisi, divisi_bawahan } = req.query;
  let idDivisi = parseIdList(id_divisi) ?? [];
  if (id_divisi && !idDivisi.length) return { error: "id_divisi tidak valid" };
  if (divisi_bawahan === "true") {
    idDivisi = await batasiKeDivisiBawahan(req.user.id, idDivisi, id_divisi);
    if (!idDivisi.length) return { kosong: true };
  }
  return {
    whereIdDivisi: idDivisi.length ? { [Op.in]: idDivisi } : { [Op.ne]: null },
  };
};

const FORMAT_TANGGAL = /^\d{4}-\d{2}-\d{2}$/;

// "2026-12" untuk tanggal (waktu lokal server, sama dengan batas filter)
const kunciBulan = (tanggal) => {
  const d = new Date(tanggal);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

// ?start_date & ?end_date (YYYY-MM-DD), keduanya wajib.
// Hasil: { error } atau { start_date, end_date, where, bulan }
// bulan: semua bulan dalam rentang, contoh ["2026-11", "2026-12"]
const rentangTanggalRekap = ({ start_date, end_date }) => {
  if (!start_date || !end_date)
    return { error: "start_date dan end_date wajib di isi" };
  if (!FORMAT_TANGGAL.test(start_date) || !FORMAT_TANGGAL.test(end_date))
    return { error: "format start_date dan end_date harus YYYY-MM-DD" };
  const [ys, ms, ds] = start_date.split("-").map(Number);
  const [ye, me, de] = end_date.split("-").map(Number);
  const awal = new Date(ys, ms - 1, ds, 0, 0, 0, 0);
  const akhir = new Date(ye, me - 1, de, 23, 59, 59, 999);
  if (
    awal.getMonth() !== ms - 1 ||
    awal.getDate() !== ds ||
    akhir.getMonth() !== me - 1 ||
    akhir.getDate() !== de
  )
    return { error: "start_date atau end_date bukan tanggal yang valid" };
  if (awal > akhir)
    return { error: "start_date tidak boleh lebih besar dari end_date" };

  const bulan = [];
  for (let d = new Date(ys, ms - 1, 1); d <= akhir; d.setMonth(d.getMonth() + 1))
    bulan.push(kunciBulan(d));

  return {
    start_date,
    end_date,
    where: { [Op.between]: [awal, akhir] },
    bulan,
  };
};

const statusKosong = (statusList) =>
  Object.fromEntries(statusList.map((s) => [s, 0]));

// Jumlah per status + total dari daftar tiket
const hitung = (tiket, statusList) => {
  const per_status = statusKosong(statusList);
  for (const t of tiket) per_status[t.status] = (per_status[t.status] ?? 0) + 1;
  return { total: tiket.length, per_status };
};

// Rincian per bulan; semua bulan dalam rentang selalu ada (0 jika kosong)
const perBulan = (tiket, bulanList, statusList, sertakanTiket) =>
  bulanList.map((bulan) => {
    const isi = tiket.filter((t) => kunciBulan(t.tanggal) === bulan);
    return {
      bulan,
      ...hitung(isi, statusList),
      ...(sertakanTiket ? { tiket: isi } : {}),
    };
  });

// Mengelompokkan tiket per divisi lalu per bulan.
// baris: [{ id_divisi, divisi, tiket }], tiket wajib punya id, status, tanggal.
// Tiket yang sama di satu divisi hanya dihitung sekali (ketidaksesuaian
// digabung). Hanya divisi yang punya tiket yang dikembalikan.
// keseluruhan: gabungan semua divisi, tiap tiket dihitung sekali.
const susunRekapDivisi = async (baris, statusList, bulanList) => {
  const rekap = new Map();
  const semuaTiket = new Map();
  for (const b of baris) {
    if (!rekap.has(b.id_divisi))
      rekap.set(b.id_divisi, {
        id_divisi: b.id_divisi,
        divisi: b.divisi,
        tiket: new Map(),
      });
    const item = rekap.get(b.id_divisi);
    const ada = item.tiket.get(b.tiket.id);
    if (ada) ada.ketidaksesuaian.push(...b.tiket.ketidaksesuaian);
    else item.tiket.set(b.tiket.id, b.tiket);
    semuaTiket.set(b.tiket.id, b.tiket);
  }

  // nama divisi diambil dari master terbaru, fallback ke nama di tiket
  const master = rekap.size
    ? await MasterDivisi.findAll({
        where: { id: [...rekap.keys()] },
        attributes: ["id", "nama_divisi"],
      })
    : [];
  const namaMaster = new Map(master.map((d) => [d.id, d.nama_divisi]));

  const data = [...rekap.values()]
    .map((item) => {
      const tiket = [...item.tiket.values()];
      return {
        id_divisi: item.id_divisi,
        divisi: namaMaster.get(item.id_divisi) ?? item.divisi,
        ...hitung(tiket, statusList),
        per_bulan: perBulan(tiket, bulanList, statusList, true),
      };
    })
    .sort(
      (a, b) =>
        b.total - a.total || String(a.divisi).localeCompare(String(b.divisi)),
    );

  const tiketUnik = [...semuaTiket.values()];
  return {
    keseluruhan: {
      ...hitung(tiketUnik, statusList),
      per_bulan: perBulan(tiketUnik, bulanList, statusList, false),
    },
    data,
  };
};

// Response kosong (mis. user tanpa divisi bawahan)
const rekapKosong = (statusList, bulanList) => ({
  keseluruhan: {
    ...hitung([], statusList),
    per_bulan: perBulan([], bulanList, statusList, false),
  },
  data: [],
});

module.exports = {
  filterDivisiRekap,
  rentangTanggalRekap,
  susunRekapDivisi,
  rekapKosong,
};
