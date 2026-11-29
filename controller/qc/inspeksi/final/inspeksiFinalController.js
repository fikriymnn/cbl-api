const InspeksiMasterPointFinal = require("../../../../model/masterData/qc/inspeksi/masterPointFinalModel");
const InspeksiMasterSubFinal = require("../../../../model/masterData/qc/inspeksi/masterSubFinalModel");
const InspeksiFinal = require("../../../../model/qc/inspeksi/final/inspeksiFinalModel");
const InspeksiFinalPoint = require("../../../../model/qc/inspeksi/final/inspeksiFinalPoint");
const InspeksiFinalSub = require("../../../../model/qc/inspeksi/final/inspeksiFinalSubModel");
const InspeksiFinalHistory = require("../../../../model/qc/inspeksi/final/inspeksiFinalHistoryModel");
const User = require("../../../../model/userModel");
const MasterKodeDoc = require("../../../../model/masterData/qc/inspeksi/masterKodeDocModel");
const { Op } = require("sequelize");
const db = require("../../../../config/database");

const axios = require("axios");
const dotenv = require("dotenv");
const DeliveryOrderService = require("../../../deliveryOrder/service/deliveryOrderService");
const ProduksiJoDoneService = require("../../../produksi/service/produksiJoDoneService");
const IncomingBarangJadiService = require("../../../finishGood/incomingBarangJadi/service/incomingBarangJadiService");

const inspeksiFinalController = {
  getInspeksiFinal: async (req, res) => {
    try {
      const {
        status,
        bagian_tiket,
        page,
        limit,
        search,
        start_date,
        end_date,
        status_approval,
      } = req.query;
      const { id } = req.params;
      const offset = (parseInt(page) - 1) * parseInt(limit);
      let obj = {};
      if (status) obj.status = status;
      if (bagian_tiket) obj.bagian_tiket = bagian_tiket;
      if (status_approval) obj.status_approval = status_approval;
      // ditambahkan ke obj (bukan menimpa) supaya filter lain tetap berlaku
      if (search)
        obj[Op.or] = [
          { no_jo: { [Op.like]: `%${search}%` } },
          { no_io: { [Op.like]: `%${search}%` } },
          { nama_produk: { [Op.like]: `%${search}%` } },
          { customer: { [Op.like]: `%${search}%` } },
        ];

      // histori approval, urut dari yang paling lama
      const includeHistory = (denganSnapshot) => ({
        model: InspeksiFinalHistory,
        as: "history",
        separate: true,
        order: [
          ["createdAt", "ASC"],
          ["id", "ASC"],
        ],
        attributes: denganSnapshot ? undefined : { exclude: ["data_snapshot"] },
        include: [{ model: User, as: "user", attributes: ["id", "nama"] }],
      });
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
      if (page && limit) {
        const length = await InspeksiFinal.count({ where: obj });
        const data = await InspeksiFinal.findAll({
          order: [["createdAt", "DESC"]],
          limit: parseInt(limit),
          offset,
          where: obj,
          include: [
            { model: InspeksiFinalSub, as: "inspeksi_final_sub" },
            { model: InspeksiFinalPoint, as: "inspeksi_final_point" },
            { model: User, as: "data_inspector" },
            includeHistory(false),
          ],
        });

        return res.status(200).json({
          data: data,
          total_page: Math.ceil(length / parseInt(limit)),
        });
      } else if (id) {
        const data1 = await InspeksiFinal.findByPk(id);

        // if (!data1.inspector) {
        //   await InspeksiFinal.update(
        //     { inspector: req.user.id },
        //     { where: { id: id } }
        //   );
        // }

        const data = await InspeksiFinal.findByPk(id, {
          include: [
            { model: InspeksiFinalSub, as: "inspeksi_final_sub" },
            { model: InspeksiFinalPoint, as: "inspeksi_final_point" },
            { model: User, as: "data_inspector" },
            includeHistory(true),
          ],
        });
        return res.status(200).json({ data });
      } else {
        const data = await InspeksiFinal.findAll({
          order: [["createdAt", "DESC"]],
          include: [{ model: User, as: "data_inspector" }],
          where: obj,
        });
        return res.status(200).json({ data });
      }
    } catch (err) {
      res.status(500).json({ msg: err.message });
    }
  },

  createInspeksiFinal: async (req, res) => {
    const {
      tanggal,
      no_jo,
      no_io,
      quantity,
      jam,
      nama_produk,
      customer,
      status_jo,
    } = req.body;
    const t = await db.transaction();
    try {
      const checkdata = await InspeksiFinal.findOne({
        where: { no_jo: no_jo, status: "incoming" },
      });
      // if (checkdata) {
      //   res
      //     .status(200)
      //     .json({
      //       msg: "JO sedang di proses oleh QC pada proses Final Inspection",
      //     });
      // } else {
      //   const qtyFinal = parseInt(quantity);
      //   const data = await InspeksiFinal.create({
      //     tanggal,
      //     no_jo,
      //     no_io,
      //     quantity,
      //     jam,
      //     nama_produk,
      //     customer,
      //     status_jo,
      //   });

      //   const masterSubFinal = await InspeksiMasterSubFinal.findOne({
      //     where: {
      //       [Op.and]: [
      //         { quantity_awal: { [Op.lte]: qtyFinal } },
      //         { quantity_akhir: { [Op.gte]: qtyFinal } },
      //       ],
      //     },
      //   });
      //   const masterPointFinal = await InspeksiMasterPointFinal.findAll({
      //     where: { status: "active" },
      //   });
      //   if (masterSubFinal) {
      //     await InspeksiFinalSub.create({
      //       id_inspeksi_final: data.id,
      //       quantity_awal: masterSubFinal.quantity_awal,
      //       quantity_akhir: masterSubFinal.quantity_akhir,
      //       jumlah: masterSubFinal.jumlah,
      //       kualitas_lulus: masterSubFinal.kualitas_lulus,
      //       kualitas_tolak: masterSubFinal.kualitas_tolak,
      //     });
      //   }

      //   for (let i = 0; i < masterPointFinal.length; i++) {
      //     await InspeksiFinalPoint.create({
      //       id_inspeksi_final: data.id,
      //       point: masterPointFinal[i].point,
      //       standar: masterPointFinal[i].standar,
      //       cara_periksa: masterPointFinal[i].cara_periksa,
      //     });
      //   }

      //   res.status(200).json({ msg: "create Successful" });
      // }
      const qtyFinal = parseInt(quantity);
      const data = await InspeksiFinal.create(
        {
          tanggal,
          no_jo,
          no_io,
          quantity,
          jam,
          nama_produk,
          customer,
          status_jo,
        },
        {
          transaction: t,
        },
      );

      const masterSubFinal = await InspeksiMasterSubFinal.findOne(
        {
          where: {
            [Op.and]: [
              { quantity_awal: { [Op.lte]: qtyFinal } },
              { quantity_akhir: { [Op.gte]: qtyFinal } },
            ],
          },
        },
        {
          transaction: t,
        },
      );
      const masterPointFinal = await InspeksiMasterPointFinal.findAll({
        where: { status: "active" },
      });
      if (masterSubFinal) {
        await InspeksiFinalSub.create(
          {
            id_inspeksi_final: data.id,
            quantity_awal: masterSubFinal.quantity_awal,
            quantity_akhir: masterSubFinal.quantity_akhir,
            jumlah: masterSubFinal.jumlah,
            kualitas_lulus: masterSubFinal.kualitas_lulus,
            kualitas_tolak: masterSubFinal.kualitas_tolak,
          },
          {
            transaction: t,
          },
        );
      }

      for (let i = 0; i < masterPointFinal.length; i++) {
        await InspeksiFinalPoint.create(
          {
            id_inspeksi_final: data.id,
            point: masterPointFinal[i].point,
            standar: masterPointFinal[i].standar,
            cara_periksa: masterPointFinal[i].cara_periksa,
          },
          {
            transaction: t,
          },
        );
      }

      await t.commit();
      res.status(200).json({ msg: "create Successful" });
    } catch (error) {
      await t.rollback();
      res.status(404).json({ msg: error.message });
    }
  },

  startInspeksiFinal: async (req, res) => {
    const id = req.params.id;
    const date = new Date();
    try {
      (await InspeksiFinal.update(
        { waktu_mulai: date, inspektor: req.user.id },
        { where: { id: id } },
      ),
        res.status(200).json({ msg: "start successfuly" }));
    } catch (error) {
      res.status(400).json({ msg: error.message });
    }
  },

  // QC mengerjakan / merevisi inspeksi final. Hasilnya menunggu approval
  // atasan dulu; incoming barang jadi baru dibuat saat approve.
  updateInspeksiFinal: async (req, res) => {
    const { id } = req.params;
    const {
      no_pallet,
      no_packing,
      qty_packing,
      inspeksi_final_point,
      inspeksi_final_sub,
      status,
      catatan,
      no_barcode,
      lama_pengerjaan,
      quantity_kirim_fg,
    } = req.body;

    if (!qty_packing)
      return res.status(400).json({
        statusCode: 400,
        status: false,
        msg: "QTY packing wajib di isi",
      });
    if (!no_packing)
      return res.status(400).json({
        statusCode: 400,
        status: false,
        msg: "No packing wajib di isi",
      });
    if (!catatan)
      return res.status(400).json({
        statusCode: 400,
        status: false,
        msg: "catatan wajib di isi",
      });
    if (!status)
      return res.status(400).json({
        statusCode: 400,
        status: false,
        msg: "Status wajib di isi",
      });
    if (!quantity_kirim_fg)
      return res.status(400).json({
        statusCode: 400,
        status: false,
        msg: "Quantity kirim FG wajib di isi",
      });

    const listPoint = Array.isArray(inspeksi_final_point)
      ? inspeksi_final_point
      : [];
    const listSub = Array.isArray(inspeksi_final_sub) ? inspeksi_final_sub : [];

    for (let i = 0; i < listPoint.length; i++) {
      if (!listPoint[i].hasil)
        return res.status(400).json({
          statusCode: 400,
          status: false,
          msg: "Hasil wajib di isi",
        });

      if (!listPoint[i].qty)
        return res.status(400).json({
          statusCode: 400,
          status: false,
          msg: "QTY reject wajib di isi",
        });
    }

    try {
      const dataFinal = await InspeksiFinal.findByPk(id);
      if (!dataFinal)
        return res
          .status(404)
          .json({ msg: "Data inspeksi final tidak ditemukan" });
      if (dataFinal.bagian_tiket !== "incoming")
        return res.status(400).json({
          statusCode: 400,
          status: false,
          msg:
            dataFinal.bagian_tiket === "approval"
              ? "Inspeksi final sedang menunggu approval atasan, tidak bisa diubah"
              : "Inspeksi final sudah selesai, tidak bisa diubah",
        });
    } catch (err) {
      return res.status(500).json({ msg: err.message });
    }

    //parse bilanagn qty_packing
    const qtyPacking = parseInt(qty_packing);

    //menghitung akar dari qty_packing
    const qtyQuadrat = Math.sqrt(qtyPacking);
    //membulatkan hasil dari akar
    const qtyQuadratFix = Math.round(qtyQuadrat);
    //penghitungan terakhir rumus
    const JumlahPacking = qtyQuadratFix + 1;

    const totalQtyReject = listPoint.reduce((total, item) => {
      return total + parseInt(item.qty);
    }, 0);

    const t = await db.transaction();
    try {
      const noDoc = await MasterKodeDoc.findByPk(14);

      await InspeksiFinal.update(
        {
          inspector: req.user.id,
          no_pallet,
          catatan,
          no_barcode,
          no_packing,
          qty_packing: qty_packing,
          jumlah_packing: JumlahPacking,
          status,
          lama_pengerjaan,
          waktu_selesai: new Date(),
          bagian_tiket: "approval",
          status_approval: "waiting",
          no_doc: noDoc.kode,
          quantity_kirim_fg: quantity_kirim_fg,
        },
        { where: { id }, transaction: t },
      );

      // where ikut id_inspeksi_final supaya point / sub milik inspeksi lain
      // tidak bisa ikut terubah
      for (let i = 0; i < listPoint.length; i++) {
        await InspeksiFinalPoint.update(
          {
            hasil: listPoint[i].hasil,
            qty: listPoint[i].qty,
          },
          {
            where: { id: listPoint[i].id, id_inspeksi_final: id },
            transaction: t,
          },
        );
      }

      for (let i = 0; i < listSub.length; i++) {
        await InspeksiFinalSub.update(
          {
            reject: totalQtyReject,
          },
          {
            where: { id: listSub[i].id, id_inspeksi_final: id },
            transaction: t,
          },
        );
      }

      // simpan isi inspeksi saat submit, supaya isi sebelum direvisi tetap ada
      const snapshot = await InspeksiFinal.findByPk(id, {
        include: [
          { model: InspeksiFinalSub, as: "inspeksi_final_sub" },
          { model: InspeksiFinalPoint, as: "inspeksi_final_point" },
        ],
        transaction: t,
      });

      await InspeksiFinalHistory.create(
        {
          id_inspeksi_final: id,
          aksi: "submit",
          status_inspeksi: status,
          note: catatan,
          id_user: req.user.id,
          data_snapshot: JSON.stringify(snapshot.toJSON()),
        },
        { transaction: t },
      );

      await t.commit();

      res.status(200).json({ msg: "Update Successful" });
    } catch (err) {
      await t.rollback();
      console.log(err.message);
      res.status(404).json({ msg: err.message });
    }
  },

  // atasan approve: proses lanjutan (incoming barang jadi / reject ke produksi)
  // yang dulu langsung jalan di updateInspeksiFinal sekarang jalan di sini
  approveInspeksiFinal: async (req, res) => {
    const { id } = req.params;
    const { note } = req.body;

    const t = await db.transaction();
    try {
      const dataFinal = await InspeksiFinal.findByPk(id, {
        transaction: t,
        lock: t.LOCK.UPDATE,
      });
      if (!dataFinal) {
        await t.rollback();
        return res
          .status(404)
          .json({ msg: "Data inspeksi final tidak ditemukan" });
      }
      if (
        dataFinal.bagian_tiket !== "approval" ||
        dataFinal.status_approval !== "waiting"
      ) {
        await t.rollback();
        return res.status(400).json({
          succes: false,
          status_code: 400,
          msg: "Inspeksi final tidak sedang menunggu approval",
        });
      }

      const hasil = await prosesHasilInspeksi(dataFinal, t);
      if (hasil.success === false) {
        await t.rollback();
        return res.status(400).json({
          succes: false,
          status_code: 400,
          msg: hasil.message,
        });
      }

      await InspeksiFinal.update(
        {
          bagian_tiket: "history",
          status_approval: "approved",
          // incoming barang jadi baru dibuat: status FG kembali menunggu
          ...(hasil.id_incoming_barang_jadi ? { status_fg: "" } : {}),
        },
        { where: { id }, transaction: t },
      );

      await InspeksiFinalHistory.create(
        {
          id_inspeksi_final: id,
          aksi: "approve",
          status_inspeksi: dataFinal.status,
          note: note || null,
          id_user: req.user.id,
          id_incoming_barang_jadi: hasil.id_incoming_barang_jadi,
        },
        { transaction: t },
      );

      await t.commit();
      res.status(200).json({ msg: "Approve Successful" });
    } catch (err) {
      await t.rollback();
      res.status(500).json({ msg: err.message });
    }
  },

  // atasan reject: kembali ke QC, isi yang sudah dibuat bisa diedit lagi
  rejectInspeksiFinal: async (req, res) => {
    const { id } = req.params;
    const { note } = req.body;

    if (typeof note !== "string" || !note.trim())
      return res.status(400).json({
        statusCode: 400,
        status: false,
        msg: "Alasan reject (note) wajib di isi",
      });

    const t = await db.transaction();
    try {
      const dataFinal = await InspeksiFinal.findByPk(id, {
        transaction: t,
        lock: t.LOCK.UPDATE,
      });
      if (!dataFinal) {
        await t.rollback();
        return res
          .status(404)
          .json({ msg: "Data inspeksi final tidak ditemukan" });
      }
      if (
        dataFinal.bagian_tiket !== "approval" ||
        dataFinal.status_approval !== "waiting"
      ) {
        await t.rollback();
        return res.status(400).json({
          succes: false,
          status_code: 400,
          msg: "Inspeksi final tidak sedang menunggu approval",
        });
      }

      await InspeksiFinal.update(
        { bagian_tiket: "incoming", status_approval: "rejected" },
        { where: { id }, transaction: t },
      );

      await InspeksiFinalHistory.create(
        {
          id_inspeksi_final: id,
          aksi: "reject",
          status_inspeksi: dataFinal.status,
          note: note.trim(),
          id_user: req.user.id,
        },
        { transaction: t },
      );

      await t.commit();
      res.status(200).json({ msg: "Reject Successful" });
    } catch (err) {
      await t.rollback();
      res.status(500).json({ msg: err.message });
    }
  },
};

// proses lanjutan setelah inspeksi final di-approve atasan:
// - bisa kirim         -> buat incoming barang jadi + JO done selesai
// - tidak bisa di kirim -> JO done di-reject ke produksi
const prosesHasilInspeksi = async (dataFinal, t) => {
  if (dataFinal.id_jo == null)
    return { success: true, id_incoming_barang_jadi: null };

  if (dataFinal.status == "bisa kirim") {
    const dataListJoDone = await ProduksiJoDoneService.getProduksiJoDoneService(
      {
        no_jo: dataFinal.no_jo,
        status_proses: "check qc",
      },
    );
    if (dataListJoDone.success === false)
      return { success: false, message: dataListJoDone.message };

    const joDone = dataListJoDone.data[0];
    if (!joDone)
      return {
        success: false,
        message: `Data JO done ${dataFinal.no_jo} dengan status check qc tidak ditemukan`,
      };

    const createIncomingBarangJadi =
      await IncomingBarangJadiService.creteIncomingBarangJadiService({
        id_jo: joDone.id_jo,
        id_jo_done: joDone.id,
        id_io: joDone.id_io,
        id_so: joDone.id_so,
        id_customer: joDone.id_customer,
        id_produk: joDone.id_produk,
        id_final_inspeksi: dataFinal.id,
        jumlah_qty: dataFinal.quantity_kirim_fg,
        transaction: t,
      });
    if (createIncomingBarangJadi.success === false)
      return { success: false, message: createIncomingBarangJadi.message };

    const doneDeliveryOrder =
      await ProduksiJoDoneService.doneProduksiJoDoneService({
        id: joDone.id,
        transaction: t,
      });
    if (doneDeliveryOrder.success === false)
      return { success: false, message: doneDeliveryOrder.message };

    return {
      success: true,
      id_incoming_barang_jadi: createIncomingBarangJadi.id,
    };
  }

  if (dataFinal.status == "tidak bisa di kirim") {
    const dataListJoDone = await ProduksiJoDoneService.getProduksiJoDoneService(
      {
        id_jo: dataFinal.id_jo,
        status_proses: "check qc",
      },
    );
    if (dataListJoDone.success === false)
      return { success: false, message: dataListJoDone.message };

    const joDone = dataListJoDone.data[0];
    if (!joDone)
      return {
        success: false,
        message: `Data JO done ${dataFinal.no_jo} dengan status check qc tidak ditemukan`,
      };

    const rejectProduksiJoDone =
      await ProduksiJoDoneService.rejectQcProduksiJoDoneService({
        id: joDone.id,
        transaction: t,
      });
    if (rejectProduksiJoDone.success === false)
      return { success: false, message: rejectProduksiJoDone.message };
  }

  return { success: true, id_incoming_barang_jadi: null };
};

module.exports = inspeksiFinalController;
