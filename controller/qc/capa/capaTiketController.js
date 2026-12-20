const CapaTicket = require("../../../model/qc/capa/capaTiketmodel");
const capaKetidaksesuain = require("../../../model/qc/capa/capaKetidakSesuaianModel");
const Users = require("../../../model/userModel");
const NcrTicket = require("../../../model/qc/ncr/ncrTicketModel");
const db = require("../../../config/database");
const { Op } = require("sequelize");
const {
  parseIdList,
  batasiKeDivisiBawahan,
} = require("../../../helper/targetDivisiFunction");
const {
  filterDivisiRekap,
  rentangTanggalRekap,
  susunRekapDivisi,
  rekapKosong,
} = require("../../../helper/rekapDivisiFunction");

const STATUS_CAPA = [
  "incoming",
  "menunggu verifikasi qa",
  "menunggu verifikasi mr",
  "di tolak qa",
  "di tolak mr",
  "di teruskan",
];

const userAttributes = { exclude: ["password"] };

const capaInclude = [
  {
    model: Users,
    as: "pelapor",
    attributes: userAttributes,
  },
  {
    model: Users,
    as: "qa",
    attributes: userAttributes,
  },
  {
    model: Users,
    as: "mr",
    attributes: userAttributes,
  },
  {
    model: capaKetidaksesuain,
    as: "data_ketidaksesuaian",
  },
];

const capaTicketController = {
  // Rekap CAPA per divisi dalam rentang start_date - end_date (wajib):
  // jumlah per status, dibagi per bulan, beserta daftar tiketnya, ditambah
  // rekap keseluruhan. Hanya divisi yang punya CAPA yang ditampilkan. CAPA
  // yang tujuannya masih department (CAPA lama / dari NCR inspeksi QC)
  // tidak ikut direkap.
  getRekapCapaDivisi: async (req, res) => {
    try {
      const { tipe_ncr, status, bagian_tiket } = req.query;

      const rentang = rentangTanggalRekap(req.query);
      if (rentang.error) return res.status(400).json({ msg: rentang.error });
      const periode = {
        start_date: rentang.start_date,
        end_date: rentang.end_date,
        bulan: rentang.bulan,
      };

      const divisi = await filterDivisiRekap(req);
      if (divisi.error) return res.status(400).json({ msg: divisi.error });
      if (divisi.kosong)
        return res
          .status(200)
          .json({ ...periode, ...rekapKosong(STATUS_CAPA, rentang.bulan) });

      const where = { id_divisi: divisi.whereIdDivisi, tanggal: rentang.where };
      if (status) where.status = status;
      if (bagian_tiket) where.bagian_tiket = bagian_tiket;
      if (tipe_ncr)
        where.id_ncr = {
          [Op.in]: db.literal(
            `(SELECT id FROM \`${NcrTicket.getTableName()}\` WHERE tipe_ncr = ${db.escape(tipe_ncr)})`,
          ),
        };

      const capa = await CapaTicket.findAll({
        where,
        attributes: [
          "id",
          "id_ncr",
          "no_capa",
          "id_divisi",
          "divisi",
          "tanggal",
          "tanggal_lapor",
          "kategori_laporan",
          "status",
          "bagian_tiket",
          "no_jo",
          "no_io",
          "nama_produk",
          "nama_pelapor",
          "nama_inspektor",
          "catatan_verifikasi_qa",
          "catatan_verifikasi_mr",
        ],
        include: [
          {
            model: capaKetidaksesuain,
            as: "data_ketidaksesuaian",
            attributes: { exclude: ["id_capa", "createdAt", "updatedAt"] },
          },
        ],
        order: [
          ["tanggal", "DESC"],
          ["id", "DESC"],
        ],
      });

      // nomor & tipe NCR asal
      const idNcr = [...new Set(capa.map((c) => c.id_ncr).filter(Boolean))];
      const ncr = idNcr.length
        ? await NcrTicket.findAll({
            where: { id: idNcr },
            attributes: ["id", "no_ncr", "tipe_ncr"],
          })
        : [];
      const ncrById = new Map(ncr.map((n) => [n.id, n]));

      const baris = capa.map((c) => {
        const { id_divisi, divisi: namaDivisi, data_ketidaksesuaian, ...tiket } =
          c.toJSON();
        const asal = ncrById.get(c.id_ncr);
        return {
          id_divisi,
          divisi: namaDivisi,
          tiket: {
            ...tiket,
            no_ncr: asal?.no_ncr ?? null,
            tipe_ncr: asal?.tipe_ncr ?? null,
            ketidaksesuaian: data_ketidaksesuaian,
          },
        };
      });

      return res.status(200).json({
        ...periode,
        ...(await susunRekapDivisi(baris, STATUS_CAPA, rentang.bulan)),
      });
    } catch (err) {
      res.status(500).json({ msg: err.message });
    }
  },

  getCapaTicket: async (req, res) => {
    try {
      const {
        status,
        statusNotEqual,
        bagian_tiket,
        tanggal,
        divisi,
        id_divisi, // boleh lebih dari satu: ?id_divisi=11,24
        department, // CAPA lama / dari NCR inspeksi QC
        id_department,
        divisi_bawahan, // "true": hanya CAPA untuk divisi bawahan user login
        page,
        limit,
      } = req.query;
      let idDivisi = parseIdList(id_divisi);
      if (idDivisi && !idDivisi.length)
        return res.status(400).json({ msg: "id_divisi tidak valid" });
      if (divisi_bawahan === "true") {
        idDivisi = await batasiKeDivisiBawahan(
          req.user.id,
          idDivisi ?? [],
          id_divisi,
        );
        // user tanpa divisi bawahan tidak boleh melihat CAPA siapa pun
        if (!idDivisi.length)
          return res.status(200).json({ data: [], total_page: 0 });
      }
      const id = req.params.id;
      const offset = (parseInt(page) - 1) * parseInt(limit);
      let obj = {};
      if (status) obj.status = status;
      if (tanggal)
        obj.tanggal = {
          [Op.between]: [
            new Date(tanggal).setHours(0, 0, 0, 0),
            new Date(tanggal).setHours(23, 59, 59, 999),
          ],
        };
      if (idDivisi) obj.id_divisi = { [Op.in]: idDivisi };
      if (divisi) obj.divisi = divisi;
      if (department) obj.department = department;
      if (id_department) obj.id_department = parseInt(id_department);
      if (bagian_tiket) obj.bagian_tiket = bagian_tiket;
      if (statusNotEqual)
        obj.status = {
          [Op.ne]: statusNotEqual,
        };
      const hasFilter = Object.keys(obj).length > 0;

      if (page && limit) {
        const length = await CapaTicket.count({ where: obj });
        const data = await CapaTicket.findAll({
          order: [["createdAt", "DESC"]],
          include: capaInclude,
          limit: parseInt(limit),
          offset,
          where: obj,
        });

        return res.status(200).json({
          data: data,
          total_page: Math.ceil(length / parseInt(limit)),
        });
      } else if (hasFilter) {
        const data = await CapaTicket.findAll({
          order: [["createdAt", "DESC"]],
          include: capaInclude,
          where: obj,
        });
        const length = await CapaTicket.count({ where: obj });
        return res.status(200).json({
          data,
          total_page: Math.ceil(length / parseInt(limit)),
        });
      } else if (id) {
        const data = await CapaTicket.findByPk(id, {
          include: capaInclude,
        });

        return res.status(200).json({ data });
      } else {
        const data = await CapaTicket.findAll({
          order: [["createdAt", "DESC"]],
          include: {
            model: Users,
            as: "pelapor",
            attributes: userAttributes,
          },
        });
        return res.status(200).json({ data });
      }
    } catch (err) {
      res.status(500).json({ msg: err.message });
    }
  },

  submitCapaTicket: async (req, res) => {
    try {
      const _id = req.params.id;
      const { nama_inspektor, data_ketidaksesuaian } = req.body;

      for (let index = 0; index < data_ketidaksesuaian.length; index++) {
        let data = data_ketidaksesuaian[index];
        if (data.analisa_penyebab == null)
          return res.status(400).json({ msg: "analisa penyebab wajib di isi" });
        if (data.tindakan_perbaikan == null)
          return res
            .status(400)
            .json({ msg: "tindakan perbaikan wajib di isi" });
        if (data.pencegahan == null)
          return res.status(400).json({ msg: "pencegahan wajib di isi" });
        if (data.pencegahan_efektif_dilakukan == null)
          return res
            .status(400)
            .json({ msg: "pencegahan efektif dilakukan wajib di isi" });
      }
      let obj = {
        status: "menunggu verifikasi qa",
        nama_inspektor: nama_inspektor,
        //id_inspektor: req.user.id,
      };

      const data = await CapaTicket.update(obj, { where: { id: _id } });

      for (let index = 0; index < data_ketidaksesuaian.length; index++) {
        await capaKetidaksesuain.update(data_ketidaksesuaian[index], {
          where: { id: data_ketidaksesuaian[index].id },
        });
      }

      return res.status(201).json({ msg: "update success" });
    } catch (err) {
      res.status(500).json({ msg: err.message });
    }
  },

  verifikasiCapaQa: async (req, res) => {
    try {
      const _id = req.params.id;
      const { status, catatan_verifikasi_qa } = req.body;
      let statusValidasi = "";
      let bagianTiket = "incoming";
      if (status == "sesuai") {
        statusValidasi = "menunggu verifikasi mr";
      } else {
        statusValidasi = "di tolak qa";
      }
      let obj = {
        id_qa: req.user.id,
        status: statusValidasi,
        bagian_tiket: bagianTiket,
      };
      if (catatan_verifikasi_qa)
        obj.catatan_verifikasi_qa = catatan_verifikasi_qa;
      await CapaTicket.update(obj, { where: { id: _id } });
      return res.status(201).json({ msg: "update success" });
    } catch (err) {
      res.status(500).json({ msg: err.message });
    }
  },

  verifikasiCapaMr: async (req, res) => {
    try {
      const _id = req.params.id;
      const { status, catatan_verifikasi_mr } = req.body;
      let statusValidasi = "";
      let bagianTiket = "incoming";
      if (status == "sesuai") {
        statusValidasi = "di teruskan";
        bagianTiket = "history";
      } else {
        statusValidasi = "di tolak mr";
        // bagianTiket = "history";
      }
      let obj = {
        id_mr: req.user.id,
        status: statusValidasi,
        bagian_tiket: bagianTiket,
      };
      if (catatan_verifikasi_mr)
        obj.catatan_verifikasi_mr = catatan_verifikasi_mr;
      await CapaTicket.update(obj, { where: { id: _id } });

      return res.status(201).json({ msg: "update success" });
    } catch (err) {
      res.status(500).json({ msg: err.message });
    }
  },
};

module.exports = capaTicketController;
