const CapaTicket = require("../../../model/qc/capa/capaTiketmodel");
const capaKetidaksesuain = require("../../../model/qc/capa/capaKetidakSesuaianModel");
const Users = require("../../../model/userModel");
const { Op } = require("sequelize");
const {
  parseIdList,
  batasiKeDivisiBawahan,
} = require("../../../helper/targetDivisiFunction");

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
