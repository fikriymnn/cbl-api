const { Op } = require("sequelize");
const PayrollBulananPeriode = require("../model/hr/payroll/payrollBulananPeriodeModel");
const PayrollBulanan = require("../model/hr/payroll/payrollBulananModel");
const Karyawan = require("../model/hr/karyawanModel");
const { TIPE_KARYAWAN } = require("./payrollMingguanHelper");

// Payroll bulanan hanya dipisah per tipe_karyawan; tipe_penggajian selalu bulanan.

// wajib = true: tipe_karyawan harus diisi. wajib = false: boleh kosong, tapi kalau diisi harus valid.
// return pesan error, atau null kalau valid
const validasiTipeKaryawanBulanan = (tipe_karyawan, wajib = true) => {
  if (wajib && !tipe_karyawan) return "tipe_karyawan wajib diisi";
  if (tipe_karyawan && !TIPE_KARYAWAN.includes(tipe_karyawan)) {
    return `tipe_karyawan harus salah satu dari: ${TIPE_KARYAWAN.join(", ")}`;
  }
  return null;
};

// periode yang beririsan tanggalnya DAN tipe_karyawan-nya sama.
// periode lama (tipe NULL) dianggap berlaku untuk semua tipe, jadi ikut bentrok.
const cariPeriodeBulananBentrok = ({ periode_dari, periode_sampai, tipe_karyawan }) =>
  PayrollBulananPeriode.findOne({
    where: {
      periode_dari: { [Op.lte]: periode_sampai },
      periode_sampai: { [Op.gte]: periode_dari },
      [Op.or]: [{ tipe_karyawan }, { tipe_karyawan: null }],
    },
  });

// karyawan yang sudah masuk payroll bulanan lain di periode yang beririsan.
// menangkap kasus karyawan pindah tipe, sehingga bisa terbayar di 2 pengajuan berbeda tipe.
const cariKaryawanSudahDibayarBulanan = async ({ periode_dari, periode_sampai, ids_karyawan }) => {
  if (!ids_karyawan.length) return [];
  return PayrollBulanan.findAll({
    attributes: ["id_karyawan", "id_payroll_periode_bulanan", "periode_dari", "periode_sampai"],
    where: {
      id_karyawan: { [Op.in]: ids_karyawan },
      periode_dari: { [Op.lte]: periode_sampai },
      periode_sampai: { [Op.gte]: periode_dari },
    },
    include: [{ model: Karyawan, as: "karyawan", attributes: ["name"] }],
  });
};

module.exports = {
  validasiTipeKaryawanBulanan,
  cariPeriodeBulananBentrok,
  cariKaryawanSudahDibayarBulanan,
};
