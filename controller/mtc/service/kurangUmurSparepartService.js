const { Op } = require("sequelize");
const ProduksiLkhProses = require("../../../model/produksi/produksiLkhProsesModel");
const MasterMesinTahapan = require("../../../model/masterData/tahapan/masterMesinTahapanModel");
const MasterSparepart = require("../../../model/masterData/masterSparepart");
const KurangUmur = require("../../../model/mtc/kurangUmurMesinModel");

/* ---- pengurangan umur sparepart dari finish LKH ----
 * jumlah   : baik + rusak_sebagian + rusak_total dari proses final result LKH
 * mesin    : produksi_lkh_proses.id_mesin (ms_mesin_tahapan) -> id_mesin_mtc (ms_mesin).
 *            id_mesin_mtc kosong = tidak mengurangi umur sparepart mana pun
 * target   : semua sparepart di mesin mtc itu, kecuali jenis_part "service"
 * log      : kurang_umur_mesin (id_produksi_lkh, id_produksi_lkh_proses, rincian qty)
 * finish ulang LKH yang sama hanya menerapkan selisih terhadap yang sudah tercatat,
 * jadi satu LKH tidak pernah mengurangi umur dua kali.
 */
const kurangUmurSparepartDariLkh = async ({
  id_produksi_lkh,
  id_jo = null, // JO dari LKH, dicatat di log
  no_jo = null,
  id_produksi_lkh_proses_final, // null jika LKH tidak punya final result
  transaction,
}) => {
  // target sekarang: final result LKH ini (bisa tidak ada / mesin belum dipetakan)
  const finalResult = id_produksi_lkh_proses_final
    ? await ProduksiLkhProses.findByPk(id_produksi_lkh_proses_final, {
        attributes: ["id", "id_mesin", "baik", "rusak_sebagian", "rusak_total"],
        transaction,
      })
    : null;

  const target = {}; // id_mesin_mtc -> jumlah
  let detailTarget = null;
  if (finalResult && finalResult.id_mesin) {
    const mesinTahapan = await MasterMesinTahapan.findByPk(finalResult.id_mesin, {
      attributes: ["id", "id_mesin_mtc"],
      transaction,
    });
    if (mesinTahapan && mesinTahapan.id_mesin_mtc) {
      const baik = Number(finalResult.baik) || 0;
      const rusakSebagian = Number(finalResult.rusak_sebagian) || 0;
      const rusakTotal = Number(finalResult.rusak_total) || 0;
      target[mesinTahapan.id_mesin_mtc] = baik + rusakSebagian + rusakTotal;
      detailTarget = {
        id_produksi_lkh_proses: finalResult.id,
        id_mesin_tahapan: mesinTahapan.id,
        baik,
        rusak_sebagian: rusakSebagian,
        rusak_total: rusakTotal,
      };
    }
  }

  // yang sudah pernah dikurangi untuk LKH ini, per mesin mtc
  const logSebelumnya = await KurangUmur.findAll({
    where: { id_produksi_lkh },
    attributes: ["id_mesin", "jumlah_dikurangi"],
    transaction,
  });
  const sudah = {};
  logSebelumnya.forEach((log) => {
    sudah[log.id_mesin] =
      (sudah[log.id_mesin] || 0) + (parseFloat(log.jumlah_dikurangi) || 0);
  });

  // terapkan selisih per mesin (positif = kurangi umur, negatif = kembalikan umur)
  const hasil = [];
  const semuaMesin = new Set([...Object.keys(target), ...Object.keys(sudah)]);
  for (const idMesinMtc of semuaMesin) {
    const selisih = (target[idMesinMtc] || 0) - (sudah[idMesinMtc] || 0);
    if (!Number.isFinite(selisih) || selisih === 0) continue;

    await MasterSparepart.decrement("sisa_umur", {
      by: selisih,
      where: {
        id_mesin: idMesinMtc,
        [Op.or]: [{ jenis_part: { [Op.ne]: "service" } }, { jenis_part: null }],
      },
      transaction,
    });

    const detail = target[idMesinMtc] !== undefined ? detailTarget : {};
    await KurangUmur.create(
      {
        id_mesin: idMesinMtc,
        jumlah_dikurangi: selisih,
        id_jo,
        no_jo,
        id_produksi_lkh,
        id_produksi_lkh_proses: detail?.id_produksi_lkh_proses || null,
        id_mesin_tahapan: detail?.id_mesin_tahapan || null,
        baik: detail?.baik ?? null,
        rusak_sebagian: detail?.rusak_sebagian ?? null,
        rusak_total: detail?.rusak_total ?? null,
      },
      { transaction },
    );
    hasil.push({ id_mesin_mtc: Number(idMesinMtc), jumlah_dikurangi: selisih });
  }

  return hasil;
};

module.exports = { kurangUmurSparepartDariLkh };
