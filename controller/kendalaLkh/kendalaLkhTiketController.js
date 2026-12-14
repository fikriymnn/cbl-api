const { Op, Sequelize } = require("sequelize");
const KendalaLkh = require("../../model/kendalaLkh/kendalaLkhModel");
const KendalaLkhDepartment = require("../../model/kendalaLkh/kendalaLkhDepartmentModel");
const { createNcrWaktu } = require("../qc/ncr/service/ncrTicketService");
const KendalaLkhTiket = require("../../model/kendalaLkh/kendalaLkhTiketModel");
const Users = require("../../model/userModel");
const db = require("../../config/database");
const {
  parseIdList,
  batasiKeDivisiBawahan,
} = require("../../helper/targetDivisiFunction");

const KendalaLkhTiketController = {
  getKendalaLkhTiket: async (req, res) => {
    const _id = req.params.id;
    const {
      status_tiket,
      jenis_kendala,
      nama_customer,
      mesin,
      start_date,
      end_date,
      limit,
      page,
      id_divisi, // boleh lebih dari satu: ?id_divisi=11,24
      divisi,
      id_department, // tiket lama (sebelum pakai divisi)
      department,
      divisi_bawahan, // "true": hanya tiket untuk divisi bawahan user login
    } = req.query;
    try {
      //console.log(req.query);
      let obj = {};
      let des = ["createdAt", "DESC"];
      let options = {};
      const offset = (page - 1) * limit;

      if (status_tiket) obj.status_tiket = status_tiket;

      if (jenis_kendala) obj.jenis_kendala = jenis_kendala;
      if (nama_customer) obj.nama_customer = nama_customer;
      if (mesin) obj.mesin = mesin;
      let idDivisi = parseIdList(id_divisi);
      if (idDivisi && !idDivisi.length)
        return res.status(400).json({ msg: "id_divisi tidak valid" });
      if (divisi_bawahan === "true") {
        idDivisi = await batasiKeDivisiBawahan(
          req.user.id,
          idDivisi ?? [],
          id_divisi,
        );
        // user tanpa divisi bawahan tidak boleh melihat tiket siapa pun
        if (!idDivisi.length)
          return res
            .status(200)
            .json(
              page && limit
                ? { total_page: 0, data: [], offset: page, limit: limit }
                : { data: [] },
            );
      }
      if (idDivisi) obj.id_divisi = { [Op.in]: idDivisi };
      if (divisi) obj.divisi = divisi;
      if (id_department) obj.id_department = id_department;
      if (department) obj.department = department;

      if (start_date && end_date) {
        obj.createdAt = {
          [Op.between]: [
            new Date(start_date).setHours(0, 0, 0, 0),
            new Date(end_date).setHours(23, 59, 59, 999),
          ],
        };
      } else if (start_date) {
        obj.tgl = {
          [Op.gte]: new Date(start_date).setHours(0, 0, 0, 0), // Set jam startDate ke 00:00:00:00
        };
      } else if (end_date) {
        obj.tgl = {
          [Op.lte]: new Date(end_date).setHours(23, 59, 59, 999),
        };
      }

      options.where = obj;
      options.order = [des];

      if (page && limit) {
        options.limit = parseInt(limit);
        options.offset = parseInt(offset);
      }

      if (_id) {
        const response = await KendalaLkhTiket.findByPk(_id, options);

        res.status(200).json({
          data: response,
        });
      } else if (page && limit) {
        const data = await KendalaLkhTiket.count({ where: obj });
        const response = await KendalaLkhTiket.findAll(options);

        res.status(200).json({
          total_page: Math.ceil(data / limit),
          data: response,
          offset: page,
          limit: limit,
        });
      } else {
        const response = await KendalaLkhTiket.findAll(options);

        res.status(200).json({
          data: response,
        });
      }
    } catch (error) {
      res.status(500).json({ msg: error.message });
    }
  },

  responKendalaLkhTiket: async (req, res) => {
    const _id = req.params.id;
    const {
      id_inspektor_p1,
      id_inspektor,
      nama_inspektor,
      analisa_penyebab,
      tindakan,
    } = req.body;

    let obj = {
      status_tiket: "history",
      id_inspektor: id_inspektor,
      id_inspektor_p1: id_inspektor_p1,
      analisa_penyebab: analisa_penyebab,
      tindakan: tindakan,
      nama_inspektor: nama_inspektor,
      stop: new Date(),
    };
    const t = await db.transaction();
    try {
      const dataKendalaLkhTiket = await KendalaLkhTiket.findByPk(_id);

      // Perbedaan dalam milidetik
      const diffInMs = Math.abs(new Date() - dataKendalaLkhTiket.start);
      const diffInMinutes = Math.floor(diffInMs / (1000 * 60)); //dalam menit
      //const diffInHours = Math.floor(diffInMs / (1000 * 60 * 60)); // Dalam jam
      //console.log(diffInMinutes);

      await KendalaLkhTiket.update(obj, { where: { id: _id }, transaction: t });

      await createNcrWaktu({
        tiket: dataKendalaLkhTiket,
        kodeKendala: dataKendalaLkhTiket.kode_kendala,
        durasiMenit: diffInMinutes,
        pelapor: {
          id_pelapor: dataKendalaLkhTiket.id_inspektor,
          id_pelapor_p1: dataKendalaLkhTiket.id_inspektor_p1,
          nama_pelapor: dataKendalaLkhTiket.nama_inspektor,
          department_pelapor:
            dataKendalaLkhTiket.divisi ?? dataKendalaLkhTiket.department,
        },
        tujuan: [dataKendalaLkhTiket],
        transaction: t,
      });

      await t.commit();
      res.status(201).json({ msg: "Ticket respon Successfuly" });
    } catch (error) {
      await t.rollback();
      res.status(400).json({ msg: error.message });
    }
  },
};

// cron.schedule("* * * * *", async () => {
//   // Tugas Anda yang akan dijalankan di sini
//   const proses = await ProsesMtc.findAll({
//     where: { status_proses: "monitoring" },
//   });
//   console.log("Tugas ini berjalan setiap menit!");
//   console.log(proses);
// });

module.exports = KendalaLkhTiketController;
