const { Sequelize, Op } = require("sequelize");
const MasalahSparepart = require("../../model/mtc/sparepartProblem");
const MasterSparepart = require("../../model/masterData/masterSparepart");
const MasterMesin = require("../../model/masterData/masterMesinModel");
const StokSparepart = require("../../model/mtc/stokSparepart");
const Ticket = require("../../model/maintenaceTicketModel");
const TicketOs3 = require("../../model/maintenanceTicketOs3Model");
const ProsesMtc = require("../../model/mtc/prosesMtc");
const ProsesMtcOs3 = require("../../model/mtc/prosesMtcOs3");
const Users = require("../../model/userModel");

const MasalahSparepartController = {
  // histori pergantian / service sparepart dari tiket maintenance (OS2 & OS3)
  getHistoriPergantianSparepart: async (req, res) => {
    const {
      page = 1,
      limit = 20,
      id_ms_sparepart,
      id_mesin, // mesin maintenance (ms_mesin)
      id_tiket,
      id_tiket_os3,
      tipe_perbaikan, // "ganti" | "service"
      status, // "incoming" (menunggu verifikasi QC) | "done"
      sumber, // "os2" | "os3"
      search, // nama sparepart lama / baru
      start_date, // tgl_ganti
      end_date,
    } = req.query;

    const where = {};
    if (id_ms_sparepart) where.id_ms_sparepart = id_ms_sparepart;
    if (id_tiket) where.id_tiket = id_tiket;
    if (id_tiket_os3) where.id_tiket_os3 = id_tiket_os3;
    if (status) where.status = status;
    if (sumber === "os2") where.id_tiket_os3 = null;
    if (sumber === "os3") where.id_tiket_os3 = { [Op.ne]: null };
    // data lama tipe_perbaikan null = ganti
    if (tipe_perbaikan === "service") where.tipe_perbaikan = "service";
    if (tipe_perbaikan === "ganti")
      where.tipe_perbaikan = { [Op.or]: [{ [Op.eq]: "ganti" }, { [Op.is]: null }] };
    if (search) {
      where[Op.or] = [
        { nama_sparepart_sebelumnya: { [Op.like]: `%${search}%` } },
        { nama_sparepart_baru: { [Op.like]: `%${search}%` } },
      ];
    }
    if (start_date && end_date) {
      where.tgl_ganti = {
        [Op.between]: [
          new Date(start_date).setHours(0, 0, 0, 0),
          new Date(end_date).setHours(23, 59, 59, 999),
        ],
      };
    }

    const limitInt = Math.min(Math.max(parseInt(limit) || 20, 1), 200);
    const pageInt = Math.max(parseInt(page) || 1, 1);
    const includeUser = (as) => ({ model: Users, as, attributes: ["id", "nama"] });

    const include = [
      {
        model: MasterSparepart,
        as: "master_sparepart",
        attributes: [
          "id",
          "kode",
          "nama_sparepart",
          "posisi_part",
          "id_mesin",
          "jenis_part",
          "actual_umur",
          "sisa_umur",
        ],
        // filter mesin lewat sparepart yang diganti
        ...(id_mesin && { where: { id_mesin }, required: true }),
        include: [
          {
            model: MasterMesin,
            as: "mesin",
            attributes: ["id", "nama_mesin", "kode_mesin"],
          },
        ],
      },
      {
        model: StokSparepart,
        as: "stok_sparepart",
        attributes: ["id", "kode", "nama_sparepart", "grade", "umur_sparepart", "stok"],
      },
      {
        model: Ticket,
        as: "problem_sparepart",
        attributes: [
          "id",
          "kode_ticket",
          "no_jo",
          "mesin",
          "operator",
          "nama_kendala",
          "kode_lkh",
          "bagian_mesin",
          "createdAt",
        ],
      },
      {
        model: TicketOs3,
        as: "problem_sparepart_os3",
        attributes: ["id", "kode_ticket", "nama_mesin", "createdAt"],
      },
      {
        model: ProsesMtc,
        as: "proses_mtc",
        attributes: ["id", "status_qc", "waktu_selesai"],
        include: [includeUser("user_eksekutor"), includeUser("user_qc")],
      },
      {
        model: ProsesMtcOs3,
        as: "proses_mtc_os3",
        attributes: ["id", "waktu_selesai"],
        include: [includeUser("user_eksekutor")],
      },
    ];

    try {
      const { count, rows } = await MasalahSparepart.findAndCountAll({
        where,
        include,
        distinct: true,
        order: [
          ["tgl_ganti", "DESC"],
          ["id", "DESC"],
        ],
        limit: limitInt,
        offset: (pageInt - 1) * limitInt,
      });

      const data = rows.map((row) => {
        const plain = row.toJSON();
        return {
          ...plain,
          tipe_perbaikan: plain.tipe_perbaikan || "ganti",
          sumber: plain.id_tiket_os3 ? "os3" : "os2",
        };
      });

      return res.status(200).json({
        succes: true,
        status_code: 200,
        data,
        total_data: count,
        total_page: Math.ceil(count / limitInt),
      });
    } catch (error) {
      return res
        .status(500)
        .json({ succes: false, status_code: 500, msg: error.message });
    }
  },

  getMasalahSparepart: async (req, res) => {
    try {
      const { id_tiket,
      id_tiket_os3,
      id_proses,
      id_proses_os3,
      id_ms_sparepart,
      id_stok_sparepart,
      nama_sparepart_sebelumnya,
      lokasi_sparepart_sebelumnya,
      grade_sparepart_sebelumnya,
      nama_sparepart_baru,
      lokasi_sparepart_baru,
      grade_sparepart_baru,
      tgl_ganti,page,limit,
      status} = req.query

      let obj = {}
      let offset = (page-1)*limit
      if (id_tiket) obj.id_tiket = id_tiket;
      if (id_tiket_os3) obj.id_tiket_os3 = id_tiket_os3;
      if (id_proses) obj.id_proses = id_proses;
      if (id_proses_os3) obj.id_proses_os3 = id_proses_os3;
      if (id_ms_sparepart) obj.id_ms_sparepart = id_ms_sparepart;
      if (id_stok_sparepart) obj.id_stok_sparepart = id_stok_sparepart;
      if (nama_sparepart_sebelumnya) obj.nama_sparepart_sebelumnya = nama_sparepart_sebelumnya;
      if (lokasi_sparepart_sebelumnya) obj.lokasi_sparepart_sebelumnya = lokasi_sparepart_sebelumnya;
      if (grade_sparepart_sebelumnya) obj.grade_sparepart_sebelumnya = grade_sparepart_sebelumnya;
      if (nama_sparepart_baru) obj.nama_sparepart_baru = nama_sparepart_baru;
      if (lokasi_sparepart_baru) obj.lokasi_sparepart_baru = lokasi_sparepart_baru;
      if (grade_sparepart_baru) obj.grade_sparepart_baru = grade_sparepart_baru;
      if (tgl_ganti) obj.tgl_ganti = tgl_ganti;
      if (status) obj.status = status;

      if(page&limit){
        const length_data = await MasalahSparepart.count({where:obj})
        const response = await MasalahSparepart.findAll({where:obj,limit:parseInt(limit),offset:parseInt(offset)});
        res.status(200).json({data:response,total_page:Math.ceil(length_data/limit)});
      }else{
        const response = await MasalahSparepart.findAll({where:obj});
        res.status(200).json(response);
      }
     
    } catch (error) {
      res.status(500).json({ msg: error.message });
    }
  },


  getMasalahSparepartById: async (req, res) => {
    try {
      const response = await MasalahSparepart.findByPk(req.params.id);
      res.status(200).json(response);
    } catch (error) {
      res.status(500).json({ msg: error.message });
    }
  },

  getMasalahSparepartByTicket: async (req, res) => {
    try {
      const response = await MasalahSparepart.findAll({where:{id_tiket:req.params.id}});
      res.status(200).json(response);
    } catch (error) {
      res.status(500).json({ msg: error.message });
    }
  },

  createMasalahSparepart: async (masalah_sparepart) => {
    
    
    
      

    try {
      const response = await MasalahSparepart.bulkCreate(masalah_sparepart);
      res.status(200).json(response);
    } catch (error) {
      res.status(500).json({ msg: error.message });
    }
  },

//   updateStokSparepart: async (req, res) => {
//     const _id = req.params.id;
//     const {
//       kode,
//       nama_sparepart,
//       nama_mesin,
//       jenis_part,
//       persen,
//       kebutuhan_bulanan,
//       stok,
//       keterangan,
//       umur_sparepart,
//       vendor,
//     } = req.body;

//     let obj = {};
//     if (kode) obj.kode = kode;
//     if (nama_sparepart) obj.nama_sparepart = nama_sparepart;
//     if (nama_mesin) obj.nama_mesin = nama_mesin;
//     if (umur_sparepart) obj.umur_sparepart = umur_sparepart;
//     if (jenis_part) obj.jenis_part = jenis_part;
//     if (persen) obj.persen = persen;
//     if (kebutuhan_bulanan) obj.kebutuhan_bulanan = kebutuhan_bulanan;
//     if (stok) obj.stok = stok;
//     if (keterangan) obj.keterangan = keterangan;
//     if (vendor) obj.vendor = vendor;

//     try {
//       await StokSparepart.update(obj, { where: { id: _id } }),
//         res.status(201).json({ msg: "Sparepart update Successfuly" });
//     } catch (error) {
//       res.status(400).json({ msg: error.message });
//     }
//   },

//   deleteStokSparepart: async (req, res) => {
//     const _id = req.params.id;
//     try {
//       await StokSparepart.destroy({ where: { id: _id } }),
//         res.status(201).json({ msg: "Sparepart delete Successfuly" });
//     } catch (error) {
//       res.status(400).json({ msg: error.message });
//     }
//   },

//   addStokSparepart: async (req, res) => {
//     const _id = req.params.id;
//     const { new_stok } = req.body;

//     if (!new_stok) return res.status(404).json({ msg: "stok required" });

//     try {
//       const sparepart = await StokSparepart.findByPk(_id);
//       const stok_sparepart = sparepart.stok + new_stok;
//       console.log(stok_sparepart);

//       await StokSparepart.update(
//         { stok: stok_sparepart },
//         { where: { id: _id } }
//       ),
//         res.status(201).json({ msg: "Sparepart update Successfuly" });
//     } catch (error) {
//       res.status(400).json({ msg: error.message });
//     }
//   },
};

module.exports = MasalahSparepartController;
