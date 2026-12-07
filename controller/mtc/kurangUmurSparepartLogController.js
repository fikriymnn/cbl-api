const { Op, Sequelize } = require("sequelize");
const KurangUmur = require("../../model/mtc/kurangUmurMesinModel");
const MasterMesinMtc = require("../../model/masterData/masterMesinModel");
const MasterMesinTahapan = require("../../model/masterData/tahapan/masterMesinTahapanModel");
const ProduksiLkh = require("../../model/produksi/produksiLkhModel");
const MasterTahapan = require("../../model/masterData/tahapan/masterTahapanModel");
const Users = require("../../model/userModel");

// relasi log -> mesin produksi & LKH (didefinisikan di sini, bukan di model,
// supaya model kurang_umur_mesin tidak menarik model produksi saat index.js dimuat)
if (!KurangUmur.associations.mesin_tahapan) {
  KurangUmur.belongsTo(MasterMesinTahapan, {
    foreignKey: "id_mesin_tahapan",
    as: "mesin_tahapan",
    constraints: false,
  });
}
if (!KurangUmur.associations.produksi_lkh) {
  KurangUmur.belongsTo(ProduksiLkh, {
    foreignKey: "id_produksi_lkh",
    as: "produksi_lkh",
    constraints: false,
  });
}

const parseTanggal = (start, end) => [
  new Date(start).setHours(0, 0, 0, 0),
  new Date(end).setHours(23, 59, 59, 999),
];

const KurangUmurSparepartLogController = {
  // riwayat pengurangan umur sparepart (dari finish LKH dan data lama)
  getLogKurangUmur: async (req, res) => {
    const {
      page = 1,
      limit = 20,
      id_mesin, // mesin maintenance (ms_mesin)
      id_mesin_tahapan, // mesin produksi
      id_jo,
      id_produksi_lkh,
      search, // no_jo
      start_date,
      end_date,
      sumber, // "lkh" | "lama"
    } = req.query;

    const where = {};
    if (id_mesin) where.id_mesin = id_mesin;
    if (id_mesin_tahapan) where.id_mesin_tahapan = id_mesin_tahapan;
    if (id_jo) where.id_jo = id_jo;
    if (id_produksi_lkh) where.id_produksi_lkh = id_produksi_lkh;
    if (search) where.no_jo = { [Op.like]: `%${search}%` };
    if (start_date && end_date) {
      where.createdAt = { [Op.between]: parseTanggal(start_date, end_date) };
    }
    if (sumber === "lkh") where.id_produksi_lkh = where.id_produksi_lkh || { [Op.ne]: null };
    if (sumber === "lama") where.id_produksi_lkh = null;

    const limitInt = Math.min(Math.max(parseInt(limit) || 20, 1), 200);
    const pageInt = Math.max(parseInt(page) || 1, 1);

    try {
      const [total, totalDikurangi, data] = await Promise.all([
        KurangUmur.count({ where }),
        KurangUmur.findOne({
          where,
          attributes: [
            [
              Sequelize.fn(
                "SUM",
                Sequelize.literal("CAST(jumlah_dikurangi AS DECIMAL(20,2))"),
              ),
              "total",
            ],
          ],
          raw: true,
        }).then((row) => row?.total),
        KurangUmur.findAll({
          where,
          include: [
            {
              model: MasterMesinMtc,
              as: "mesin",
              attributes: ["id", "nama_mesin", "kode_mesin"],
            },
            {
              model: MasterMesinTahapan,
              as: "mesin_tahapan",
              attributes: ["id", "nama_mesin", "kode_mesin"],
            },
            {
              model: ProduksiLkh,
              as: "produksi_lkh",
              attributes: ["id", "no_jo", "no_io", "customer", "produk"],
              include: [
                { model: Users, as: "operator", attributes: ["id", "nama"] },
                {
                  model: MasterTahapan,
                  as: "tahapan",
                  attributes: ["id", "nama_tahapan"],
                },
              ],
            },
          ],
          order: [
            ["createdAt", "DESC"],
            ["id", "DESC"],
          ],
          limit: limitInt,
          offset: (pageInt - 1) * limitInt,
        }),
      ]);

      const result = data.map((item) => {
        const plain = item.toJSON();
        return {
          ...plain,
          // kolom lama bertipe string -> angka
          jumlah_dikurangi: parseFloat(plain.jumlah_dikurangi) || 0,
          sumber: plain.id_produksi_lkh ? "lkh" : "lama",
        };
      });

      return res.status(200).json({
        succes: true,
        status_code: 200,
        data: result,
        total_data: total,
        total_page: Math.ceil(total / limitInt),
        total_dikurangi: parseFloat(totalDikurangi) || 0,
      });
    } catch (error) {
      return res
        .status(500)
        .json({ succes: false, status_code: 500, msg: error.message });
    }
  },
};

module.exports = KurangUmurSparepartLogController;
