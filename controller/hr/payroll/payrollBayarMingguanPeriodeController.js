const { Op, Sequelize, where } = require("sequelize");
const Karyawan = require("../../../model/hr/karyawanModel");
const PengajuanPinjaman = require("../../../model/hr/pengajuanPinjaman/pengajuanPinjamanModel");
const KaryawanBiodata = require("../../../model/hr/karyawan/karyawanBiodataModel");
const PayrollMingguan = require("../../../model/hr/payroll/payrollMingguanModel");
const PayrollMingguanPeriode = require("../../../model/hr/payroll/payrollMingguanPeriodeModel");
const PayrollMingguanDetail = require("../../../model/hr/payroll/payrollMingguanDetailModel");
const MasterDepartment = require("../../../model/masterData/hr/masterDeprtmentModel");
const MasterDivisi = require("../../../model/masterData/hr/masterDivisiModel");
const MasterJabatan = require("../../../model/masterData/hr/masterJabatanModel");
const User = require("../../../model/userModel");

const db = require("../../../config/database");
const {
  validasiTipePayroll,
  cariPeriodeBentrok,
  cariKaryawanSudahDibayar,
} = require("../../../helper/payrollMingguanHelper");

const PayrollBayarPeriodeController = {
  getPayrollBayarMingguanPeriode: async (req, res) => {
    const _id = req.params.id;
    const { page, limit, search, id_karyawan, tipe_penggajian, tipe_karyawan } =
      req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    let obj = {};
    // if (search)
    //   obj = {
    //     [Op.or]: [{ name: { [Op.like]: `%${search}%` } }],
    //   };

    if (id_karyawan) obj.id_karyawan = id_karyawan;
    if (tipe_penggajian) obj.tipe_penggajian = tipe_penggajian;
    if (tipe_karyawan) obj.tipe_karyawan = tipe_karyawan;
    try {
      if (page && limit) {
        const length = await PayrollMingguanPeriode.count({ where: obj });
        const data = await PayrollMingguanPeriode.findAll({
          order: [["createdAt", "DESC"]],
          limit: parseInt(limit),
          offset,
          include: [
            {
              model: PayrollMingguan,
              as: "payroll_detail",
              include: [
                {
                  model: Karyawan,
                  as: "karyawan",
                  include: [
                    {
                      model: KaryawanBiodata,
                      as: "biodata_karyawan",
                      include: [
                        {
                          model: MasterDepartment,
                          as: "department",
                        },
                      ],
                    },
                  ],
                },
                {
                  model: PayrollMingguanDetail,
                  as: "detail_payroll",
                },
                {
                  model: Karyawan,
                  as: "karyawan_hr",
                },
                {
                  model: MasterDepartment,
                  as: "department",
                },
                {
                  model: MasterDivisi,
                  as: "divisi",
                },
                {
                  model: MasterJabatan,
                  as: "jabatan",
                },
              ],
            },
          ],
          where: obj,
        });

        return res.status(200).json({
          data: data,
          total_page: Math.ceil(length / parseInt(limit)),
        });
      } else if (_id) {
        const data = await PayrollMingguanPeriode.findByPk(_id, {
          include: [
            {
              model: PayrollMingguan,
              as: "payroll_detail",
              include: [
                {
                  model: Karyawan,
                  as: "karyawan",
                  include: [
                    {
                      model: KaryawanBiodata,
                      as: "biodata_karyawan",
                      include: [
                        {
                          model: MasterDepartment,
                          as: "department",
                        },
                      ],
                    },
                  ],
                },
                {
                  model: PayrollMingguanDetail,
                  as: "detail_payroll",
                },
                {
                  model: Karyawan,
                  as: "karyawan_hr",
                },
                {
                  model: MasterDepartment,
                  as: "department",
                },
                {
                  model: MasterDivisi,
                  as: "divisi",
                },
                {
                  model: MasterJabatan,
                  as: "jabatan",
                },
              ],
            },
            {
              model: User,
              as: "user_create",
            },
            {
              model: User,
              as: "user_submit",
            },
            {
              model: User,
              as: "user_approve",
            },
            {
              model: User,
              as: "user_pay",
            },
          ],
        });
        return res.status(200).json({
          data: data,
        });
      } else {
        const data = await PayrollMingguanPeriode.findAll({
          order: [["createdAt", "DESC"]],

          include: [
            {
              model: PayrollMingguan,
              as: "payroll_detail",
              include: [
                {
                  model: Karyawan,
                  as: "karyawan",
                  include: [
                    {
                      model: KaryawanBiodata,
                      as: "biodata_karyawan",
                      include: [
                        {
                          model: MasterDepartment,
                          as: "department",
                        },
                      ],
                    },
                  ],
                },
                {
                  model: PayrollMingguanDetail,
                  as: "detail_payroll",
                },
                {
                  model: Karyawan,
                  as: "karyawan_hr",
                },
                {
                  model: MasterDepartment,
                  as: "department",
                },
                {
                  model: MasterDivisi,
                  as: "divisi",
                },
                {
                  model: MasterJabatan,
                  as: "jabatan",
                },
              ],
            },
          ],
          where: obj,
        });
        return res.status(200).json({
          data: data,
        });
      }
    } catch (error) {
      res.status(500).json({ msg: error.message });
    }
  },

  checkPayrollBayarMingguanPeriode: async (req, res) => {
    const { periode_dari, periode_sampai, tipe_penggajian, tipe_karyawan } =
      req.query;

    if (!periode_dari || !periode_sampai)
      return res
        .status(400)
        .json({ msg: "periode_dari dan periode_sampai wajib diisi" });
    const errorTipe = validasiTipePayroll(tipe_penggajian, tipe_karyawan);
    if (errorTipe) return res.status(400).json({ msg: errorTipe });

    try {
      const checkPeriode = await cariPeriodeBentrok({
        periode_dari,
        periode_sampai,
        tipe_penggajian,
        tipe_karyawan,
      });

      if (checkPeriode) {
        return res.status(404).json({
          status_code: 404,
          success: false,
          data: checkPeriode,
          msg: "Periode sudah ada atau bentrok dengan data lain",
        });
      } else {
        return res.status(200).json({
          status_code: 200,
          success: true,
          data: checkPeriode,
          msg: "Periode belum ada atau tidak bentrok dengan data lain",
        });
      }
    } catch (error) {
      res.status(500).json({ msg: error.message });
    }
  },

  createPayrollBayarMingguanPeriode: async (req, res) => {
    const { data_payroll } = req.body;

    if (!data_payroll?.periode_dari || !data_payroll?.periode_sampai)
      return res
        .status(400)
        .json({ msg: "periode_dari dan periode_sampai wajib diisi" });
    if (!Array.isArray(data_payroll.detail) || !data_payroll.detail.length)
      return res.status(400).json({ msg: "detail payroll kosong" });

    const { periode_dari, periode_sampai, tipe_penggajian, tipe_karyawan } =
      data_payroll;
    const errorTipe = validasiTipePayroll(tipe_penggajian, tipe_karyawan);
    if (errorTipe) return res.status(400).json({ msg: errorTipe });

    // semua karyawan di detail harus sesuai tipe pengajuan
    const tidakSesuaiTipe = data_payroll.detail
      .map((d) => d.summaryPayroll)
      .filter(
        (s) =>
          s.tipe_penggajian !== tipe_penggajian ||
          s.tipe_karyawan !== tipe_karyawan,
      );
    if (tidakSesuaiTipe.length)
      return res.status(400).json({
        msg: `Ada karyawan yang tidak sesuai tipe ${tipe_penggajian} - ${tipe_karyawan}`,
        data: tidakSesuaiTipe.map((s) => ({
          id_karyawan: s.id_karyawan,
          nama_karyawan: s.nama_karyawan,
          tipe_penggajian: s.tipe_penggajian,
          tipe_karyawan: s.tipe_karyawan,
        })),
      });

    try {
      const periodeBentrok = await cariPeriodeBentrok({
        periode_dari,
        periode_sampai,
        tipe_penggajian,
        tipe_karyawan,
      });
      if (periodeBentrok)
        return res.status(400).json({
          data: periodeBentrok,
          msg: "Periode sudah ada atau bentrok dengan data lain",
        });

      const sudahDibayar = await cariKaryawanSudahDibayar({
        periode_dari,
        periode_sampai,
        ids_karyawan: data_payroll.detail.map(
          (d) => d.summaryPayroll.id_karyawan,
        ),
      });
      if (sudahDibayar.length)
        return res.status(400).json({
          msg: "Ada karyawan yang sudah masuk payroll lain di periode yang bentrok",
          data: sudahDibayar,
        });
    } catch (error) {
      return res.status(500).json({ msg: error.message });
    }

    const t = await db.transaction();

    try {
      const dataPayrollPeriode = await PayrollMingguanPeriode.create(
        {
          id_hr: req.user.id_karyawan,
          periode_dari,
          periode_sampai,
          tipe_penggajian,
          tipe_karyawan,
          tgl_bayar: new Date(),
          total: data_payroll.total,
          status: "draft",
          id_user_create: req.user.id,
        },
        { transaction: t },
      );

      for (let i = 0; i < data_payroll.detail.length; i++) {
        const data = data_payroll.detail[i].summaryPayroll;
        const dataPayrollbayar = await PayrollMingguan.create(
          {
            id_payroll_periode: dataPayrollPeriode.id,
            id_karyawan: data.id_karyawan,
            id_hr: req.user.id_karyawan,
            id_department: data.id_department,
            id_divisi: data.id_divisi,
            id_jabatan: data.id_jabatan,
            nama_department: data.department,
            nama_divisi: data.divisi,
            nama_jabatan: data.jabatan,
            periode_dari: data_payroll.periode_dari,
            periode_sampai: data_payroll.periode_sampai,
            total_upah: parseInt(data.total),
            sub_total_upah: parseInt(data.sub_total),
            pengurangan_penambahan: parseInt(data.pengurangan_penambahan),
            note_pengurangan_penambahan: data.note_pengurangan_penambahan,
            total_potongan: data.total_potongan,
            tipe_penggajian: data.tipe_penggajian,
            tipe_karyawan: data.tipe_karyawan,
          },
          { transaction: t },
        );

        for (let i = 0; i < data.rincian.length; i++) {
          const data2 = data.rincian[i];
          await PayrollMingguanDetail.create(
            {
              id_payroll_mingguan: dataPayrollbayar.id,
              label: data2.label,
              jumlah: data2.jumlah,
              nilai: data2.nilai,
              total: data2.total,
              tipe: "bayaran",
            },
            { transaction: t },
          );
        }
        for (let i = 0; i < data.upahHarianSakit.length; i++) {
          const data3 = data.upahHarianSakit[i];
          await PayrollMingguanDetail.create(
            {
              id_payroll_mingguan: dataPayrollbayar.id,
              label: data3.label,
              jumlah: data3.jumlah,
              nilai: data3.nilai,
              total: data3.total,
              tipe: "bayaran",
            },
            { transaction: t },
          );
        }

        for (let i = 0; i < data.potongan.length; i++) {
          const data4 = data.potongan[i];
          await PayrollMingguanDetail.create(
            {
              id_payroll_mingguan: dataPayrollbayar.id,
              label: data4.label,
              jumlah: data4.jumlah,
              nilai: data4.nilai,
              total: data4.total,
              tipe: "potongan",
            },
            { transaction: t },
          );
        }

        if (data.potonganPinjaman) {
          await PayrollMingguanDetail.create(
            {
              id_payroll_mingguan: dataPayrollbayar.id,
              label: "pinjaman",
              jumlah: 1,
              nilai: data.potonganPinjaman.jumlah_cicilan,
              total: data.potonganPinjaman.jumlah_cicilan,
              tipe: "potongan",
            },
            { transaction: t },
          );

          const sisaPinjaman =
            data.potonganPinjaman.sisa_pinjaman -
            data.potonganPinjaman.jumlah_cicilan;

          await PengajuanPinjaman.update(
            {
              sisa_tempo_cicilan: data.potonganPinjaman.sisa_tempo_cicilan - 1,
              sisa_pinjaman: sisaPinjaman,
              status_pinjaman: sisaPinjaman == 0 ? "lunas" : "belum lunas",
            },
            { where: { id: data.potonganPinjaman.id }, transaction: t },
          );
        }
      }

      await t.commit();
      res.status(200).json({
        msg: "pembayaran berhasil",
      });
    } catch (error) {
      await t.rollback();
      res.status(500).json({ msg: error.message });
    }
  },

  submitPayrollMingguanPeriode: async (req, res) => {
    const _id = req.params.id;

    const t = await db.transaction();

    try {
      const dataPayrollPeriode = await PayrollMingguanPeriode.update(
        {
          status: "incoming approved",
          id_user_submit: req.user.id,
        },
        { where: { id: _id }, transaction: t },
      );

      await t.commit();
      res.status(200).json({
        msg: "submit berhasil",
      });
    } catch (error) {
      await t.rollback();
      res.status(500).json({ msg: error.message });
    }
  },

  approvePayrollBayarMingguanPeriode: async (req, res) => {
    const _id = req.params.id;

    const t = await db.transaction();

    try {
      const dataPayrollPeriode = await PayrollMingguanPeriode.update(
        {
          status: "incoming pay",
          id_user_approve: req.user.id,
        },
        { where: { id: _id }, transaction: t },
      );

      await t.commit();
      res.status(200).json({
        msg: "approve berhasil",
      });
    } catch (error) {
      await t.rollback();
      res.status(500).json({ msg: error.message });
    }
  },

  rejectPayrollBayarMingguanPeriode: async (req, res) => {
    const _id = req.params.id;

    const t = await db.transaction();

    try {
      const dataPayrollPeriode = await PayrollMingguanPeriode.update(
        {
          status: "rejected",
          id_user_reject: req.user.id,
        },
        { where: { id: _id }, transaction: t },
      );

      await t.commit();
      res.status(200).json({
        msg: "reject berhasil",
      });
    } catch (error) {
      await t.rollback();
      res.status(500).json({ msg: error.message });
    }
  },
  bayarPayrollBayarMingguanPeriode: async (req, res) => {
    const _id = req.params.id;

    const t = await db.transaction();

    try {
      const dataPayrollPeriode = await PayrollMingguanPeriode.update(
        {
          status: "done",
          id_user_pay: req.user.id,
        },
        { where: { id: _id }, transaction: t },
      );

      await t.commit();
      res.status(200).json({
        msg: "pembayaran berhasil",
      });
    } catch (error) {
      await t.rollback();
      res.status(500).json({ msg: error.message });
    }
  },
};

module.exports = PayrollBayarPeriodeController;
