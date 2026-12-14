const MasterDivisi = require("../model/masterData/hr/masterDivisiModel");

// target_divisi di ms_kode_produksi berisi daftar ID divisi (ms_divisi).
// Bisa terkirim sebagai string JSON, termasuk yang ter-escape berlapis
// ("\"[2]\""), jadi di-parse sampai dapat array.
const parseDivisiIds = (raw) => {
  let value = raw;
  for (let i = 0; i < 5 && typeof value === "string"; i++) {
    try {
      value = JSON.parse(value);
    } catch (err) {
      return [];
    }
  }
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(
      value
        .map((item) => Number(item?.id_divisi ?? item))
        .filter((id) => Number.isInteger(id) && id > 0)
    ),
  ];
};

// Mengubah target_divisi menjadi format yang dipakai tiket:
// [{ id_divisi, divisi }]
const resolveTargetDivisi = async (raw) => {
  const ids = parseDivisiIds(raw);
  if (ids.length === 0) return [];

  const divisi = await MasterDivisi.findAll({ where: { id: ids } });
  return ids.map((id) => ({
    id_divisi: id,
    divisi: divisi.find((item) => Number(item.id) === id)?.nama_divisi ?? null,
  }));
};

// Data tujuan yang disalin dari satu tabel tiket ke tabel tiket berikutnya
// (LKH -> kendala/mtc -> NCR -> CAPA). Kolom department ikut disalin supaya
// tiket lama (sebelum pakai divisi) dan NCR dari inspeksi QC tetap terbawa.
const salinTujuan = (item) => ({
  id_divisi: item?.id_divisi ?? null,
  divisi: item?.divisi ?? null,
  id_department: item?.id_department ?? null,
  department: item?.department ?? null,
});

// Filter ?id_divisi=11,24 -> [11, 24]. null jika param tidak dikirim,
// [] jika dikirim tapi tidak valid.
const parseIdList = (raw) => {
  if (raw === undefined || raw === null || raw === "") return null;
  return String(raw)
    .split(",")
    .map((v) => Number(v.trim()))
    .filter((v) => Number.isInteger(v));
};

// ?divisi_bawahan=true -> daftar id divisi bawahan user login.
// Dibaca dari DB, bukan dari token: isi token hanya snapshot saat login.
// Jika id_divisi juga dikirim, hasilnya dibatasi ke divisi bawahan saja.
// Hasil [] berarti user tidak boleh melihat tiket divisi mana pun.
const batasiKeDivisiBawahan = async (idUser, idDivisi, idDivisiDikirim) => {
  // require di sini: userModel punya require melingkar dengan model tiket
  const Users = require("../model/userModel");
  const user = await Users.findByPk(idUser, {
    attributes: ["divisi_bawahan"],
  });
  const bawahan = parseDivisiIds(user?.divisi_bawahan);
  return idDivisiDikirim
    ? idDivisi.filter((v) => bawahan.includes(v))
    : bawahan;
};

module.exports = {
  parseDivisiIds,
  resolveTargetDivisi,
  salinTujuan,
  parseIdList,
  batasiKeDivisiBawahan,
};
