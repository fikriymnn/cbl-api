const db = require("../../../../config/database");
const { Op, Sequelize, where } = require("sequelize");
const IncomingBarangJadi = require("../../../../model/finishGood/incomingBarangJadiModel");
const GudangFinishGood = require("../../../../model/finishGood/gudangFinishGoodModel");
const IoModel = require("../../../../model/marketing/io/ioModel");
const SoModel = require("../../../../model/marketing/so/soModel");
const JobOrderDone = require("../../../../model/produksi/produksiJoDoneModel");
const JobOrder = require("../../../../model/ppic/jobOrder/jobOrderModel");
const MasterCustomer = require("../../../../model/masterData/marketing/masterCustomerModel");
const MasterProduk = require("../../../../model/masterData/marketing/masterProdukModel");
const MasterHargaPengiriman = require("../../../../model/masterData/marketing/masterHargaPengirimanModel");
const Users = require("../../../../model/userModel");
const InspeksiFinal = require("../../../../model/qc/inspeksi/final/inspeksiFinalModel");
const InspeksiFinalHistory = require("../../../../model/qc/inspeksi/final/inspeksiFinalHistoryModel");
const GudangFinishGoodService = require("../../gudangFinishGood/service/gudangFinishGoodService");
const MutasiBarangFinishGoodService = require("../../mutasiBarangFinishGood/service/mutasiBarangFinishGoodService");

const IncomingBarangJadiService = {
  getIncomingBarangJadiService: async ({
    id,
    page,
    limit,
    start_date,
    end_date,
    status,
    status_ticket,
    search,
    id_jo,
    id_io,
    id_so,
    id_customer,
    id_produk,
  }) => {
    const offset = (parseInt(page) - 1) * parseInt(limit);
    let obj = {};
    if (search) {
      obj = {
        [Op.or]: [
          { no_jo: { [Op.like]: `%${search}%` } },
          { no_io: { [Op.like]: `%${search}%` } },
          { no_so: { [Op.like]: `%${search}%` } },
          { customer: { [Op.like]: `%${search}%` } },
          { produk: { [Op.like]: `%${search}%` } },
        ],
      };
    }
    if (status) obj.status = status;
    if (id_jo) obj.id_jo = id_jo;
    if (id_io) obj.id_io = id_io;
    if (id_so) obj.id_so = id_so;
    if (id_customer) obj.id_customer = id_customer;
    if (id_produk) obj.id_produk = id_produk;
    if (status_ticket) obj.status_ticket = status_ticket;

    if (start_date && end_date) {
      const startDate = new Date(start_date).setHours(0, 0, 0, 0);
      const endDate = new Date(end_date).setHours(23, 59, 59, 999);
      obj.createdAt = { [Op.between]: [startDate, endDate] };
    }
    try {
      if (page && limit) {
        const length = await IncomingBarangJadi.count({ where: obj });
        const data = await IncomingBarangJadi.findAll({
          order: [["createdAt", "DESC"]],
          limit: parseInt(limit),
          offset,
          where: obj,
          include: [
            {
              model: SoModel,
              as: "so",
              attributes: ["no_so", "tgl_pengiriman"],
            },
            {
              model: MasterCustomer,
              as: "detail_customer",
            },
            {
              model: Users,
              as: "user",
            },
          ],
        });
        return {
          status: 200,
          success: true,
          data: data,
          total_page: Math.ceil(length / parseInt(limit)),
        };
      } else if (id) {
        const data = await IncomingBarangJadi.findByPk(id);
        return {
          status: 200,
          success: true,
          data: data,
          include: [
            {
              model: MasterCustomer,
              as: "detail_customer",
            },
            {
              model: Users,
              as: "user",
            },
          ],
        };
      } else {
        const data = await IncomingBarangJadi.findAll({
          order: [["createdAt", "DESC"]],
          where: obj,
          include: [
            {
              model: MasterCustomer,
              as: "detail_customer",
            },
            {
              model: Users,
              as: "user",
            },
          ],
        });
        return {
          status: 200,
          success: true,
          data: data,
        };
      }
    } catch (error) {
      return {
        status: 500,
        success: false,
        message: error.message,
      };
    }
  },

  creteIncomingBarangJadiService: async ({
    id_jo,
    id_jo_done,
    id_io,
    id_so,
    id_customer,
    id_produk,
    id_final_inspeksi,
    jumlah_qty,
    transaction = null,
  }) => {
    const t = transaction || (await db.transaction());

    try {
      //cek data jo
      const dataJo = await JobOrder.findByPk(id_jo);
      if (!dataJo) {
        return {
          status_code: 404,
          success: false,
          message: "Data JO Tidak Ditemukan",
        };
      }
      //cek data io
      const dataIo = await IoModel.findByPk(id_io);
      if (!dataIo) {
        return {
          status_code: 404,
          success: false,
          message: "Data IO Tidak Ditemukan",
        };
      }
      //cek data so
      const dataSo = await SoModel.findByPk(id_so);
      if (!dataSo) {
        return {
          status_code: 404,
          success: false,
          message: "Data SO Tidak Ditemukan",
        };
      }
      //cek data customer
      const dataCustomer = await MasterCustomer.findByPk(id_customer);
      //sementara dimatikan karena contoh data tidak ada
      //   if (!dataCustomer) {
      //     return {
      //       status_code: 404,
      //       success: false,
      //       message: "Data Customer Tidak Ditemukan",
      //     };
      //   }
      //cek data Produk
      const dataProduk = await MasterProduk.findByPk(id_produk);
      //sementara dimatikan karena contoh data tidak ada
      //   if (!dataProduk) {
      //     return {
      //       status_code: 404,
      //       success: false,
      //       message: "Data Produk Tidak Ditemukan",
      //     };
      //   }

      const dataIncoming = await IncomingBarangJadi.create(
        {
          id_jo: id_jo,
          id_jo_done: id_jo_done,
          id_io: id_io,
          id_so: id_so,
          id_customer: id_customer,
          id_produk: id_produk,
          id_final_inspeksi: id_final_inspeksi,
          no_jo: dataJo?.no_jo || null,
          no_io: dataIo?.no_io || null,
          no_so: dataSo?.no_so || null,
          no_po_customer: dataSo?.no_po_customer || null,
          customer: dataCustomer?.nama_customer || null,
          produk: dataProduk?.nama_produk || null,
          po_qty: dataSo?.po_qty || 0,
          jumlah_qty: jumlah_qty,
          toleransi_pengiriman: dataCustomer?.toleransi_pengiriman || null,
          note: dataSo?.note || null,
        },
        { transaction: t },
      );
      if (!transaction) await t.commit();
      return {
        status_code: 200,
        success: true,
        message: "create success",
        id: dataIncoming.id,
      };
    } catch (error) {
      if (!transaction) await t.rollback();
      throw { success: false, message: error.message };
    }
  },

  rejectIncomingBarangJadiService: async ({
    id,
    note_user,
    id_user,
    transaction = null,
  }) => {
    const t = transaction || (await db.transaction());

    try {
      //cek data incoming + LOCK baris ini sampai transaksi selesai
      const dataIncomingBarangJadi = await IncomingBarangJadi.findByPk(id, {
        transaction: t,
        lock: t.LOCK.UPDATE,
      });
      if (!dataIncomingBarangJadi) {
        if (!transaction) await t.rollback();
        return {
          status_code: 404,
          success: false,
          message: "Data Tidak Ditemukan",
        };
      }

      // guard: hanya data yang belum diproses (approve / reject)
      if (dataIncomingBarangJadi.status !== "progress") {
        if (!transaction) await t.rollback();
        return {
          status_code: 409,
          success: false,
          message: `Data sudah di${dataIncomingBarangJadi.status} sebelumnya`,
        };
      }

      if (!dataIncomingBarangJadi.id_final_inspeksi) {
        if (!transaction) await t.rollback();
        return {
          status_code: 400,
          success: false,
          message: "Data inspeksi final tidak ditemukan, tidak bisa dikembalikan ke QC",
        };
      }

      const dataJoDone = await JobOrderDone.findByPk(
        dataIncomingBarangJadi.id_jo_done,
        { transaction: t },
      );
      if (!dataJoDone) {
        if (!transaction) await t.rollback();
        return {
          status_code: 404,
          success: false,
          message: "Data Jo Done Tidak Ditemukan",
        };
      }

      const dataFinal = await InspeksiFinal.findByPk(
        dataIncomingBarangJadi.id_final_inspeksi,
        { transaction: t },
      );
      if (!dataFinal) {
        if (!transaction) await t.rollback();
        return {
          status_code: 404,
          success: false,
          message: "Data inspeksi final tidak ditemukan",
        };
      }

      await IncomingBarangJadi.update(
        {
          note_user: note_user,
          status: "rejected",
          status_ticket: "history",
          id_user: id_user,
        },
        { where: { id: id }, transaction: t },
      );

      // reject FG kembali ke QC (bukan ke produksi): JO done kembali ke
      // status "check qc" supaya saat inspeksi final di-approve lagi,
      // incoming barang jadi baru bisa dibuat. qty_kirim & is_jo_done tetap,
      // karena barangnya sama dan masih di QC.
      await JobOrderDone.update(
        {
          status: "progress",
          status_proses: "check qc",
        },
        { where: { id: dataJoDone.id }, transaction: t },
      );

      // inspeksi final dibuka lagi untuk dikerjakan ulang oleh QC
      await InspeksiFinal.update(
        {
          status_fg: "rejected",
          bagian_tiket: "incoming",
          status_approval: "rejected fg",
        },
        {
          where: { id: dataFinal.id },
          transaction: t,
        },
      );

      await InspeksiFinalHistory.create(
        {
          id_inspeksi_final: dataFinal.id,
          aksi: "reject fg",
          status_inspeksi: dataFinal.status,
          note: note_user || null,
          id_user: id_user,
          id_incoming_barang_jadi: dataIncomingBarangJadi.id,
        },
        { transaction: t },
      );
      if (!transaction) await t.commit();
      return {
        status_code: 200,
        success: true,
        message: "reject success",
      };
    } catch (error) {
      if (!transaction) await t.rollback();
      throw { success: false, message: error.message };
    }
  },

  approveIncomingBarangJadiService: async ({
    id,
    note_user,
    id_user,
    transaction = null,
  }) => {
    const t = transaction || (await db.transaction());

    try {
      // cek data jo + LOCK baris ini sampai transaksi selesai
      const dataIncomingBarangJadi = await IncomingBarangJadi.findByPk(id, {
        transaction: t,
        lock: t.LOCK.UPDATE, // SELECT ... FOR UPDATE
      });

      if (!dataIncomingBarangJadi) {
        if (!transaction) await t.rollback();
        return {
          status_code: 404,
          success: false,
          message: "Data Tidak Ditemukan",
        };
      }

      // guard: kalau sudah approved / rejected, request berikutnya berhenti di sini
      if (dataIncomingBarangJadi.status !== "progress") {
        if (!transaction) await t.rollback();
        return {
          status_code: 409,
          success: false,
          message: `Data sudah di${dataIncomingBarangJadi.status} sebelumnya`,
        };
      }

      await IncomingBarangJadi.update(
        {
          note_user: note_user,
          status: "approved",
          status_ticket: "history",
          id_user: id_user,
        },
        { where: { id: id }, transaction: t },
      );

      const createGudangFG =
        await GudangFinishGoodService.creteGudangFinishGoodService({
          id_customer: dataIncomingBarangJadi.id_customer,
          id_io: dataIncomingBarangJadi.id_io,
          id_jo: dataIncomingBarangJadi.id_jo,
          id_produk: dataIncomingBarangJadi.id_produk,
          id_so: dataIncomingBarangJadi.id_so,
          jumlah_qty: dataIncomingBarangJadi.jumlah_qty,
          transaction: t,
        });

      if (createGudangFG.success === false) {
        if (!transaction) await t.rollback();
        throw {
          succes: false,
          status_code: 400,
          message: createGudangFG.message,
        };
      }

      const createMutasiBarang =
        await MutasiBarangFinishGoodService.creteMutasiBarangFinishGoodService({
          id_customer: dataIncomingBarangJadi.id_customer,
          id_io: dataIncomingBarangJadi.id_io,
          id_jo: dataIncomingBarangJadi.id_jo,
          id_produk: dataIncomingBarangJadi.id_produk,
          id_so: dataIncomingBarangJadi.id_so,
          id_user: id_user,
          jumlah_qty: dataIncomingBarangJadi.jumlah_qty,
          type_mutasi: "masuk",
          transaction: t,
        });

      if (createMutasiBarang.success === false) {
        if (!transaction) await t.rollback();
        throw {
          succes: false,
          status_code: 400,
          message: createMutasiBarang.message,
        };
      }

      await InspeksiFinal.update(
        { status_fg: "approved" },
        {
          where: { id: dataIncomingBarangJadi.id_final_inspeksi },
          transaction: t,
        },
      );

      if (!transaction) await t.commit();
      return {
        status_code: 200,
        success: true,
        message: "approve success",
      };
    } catch (error) {
      if (!transaction) await t.rollback();
      throw { success: false, message: error.message };
    }
  },
};

module.exports = IncomingBarangJadiService;
