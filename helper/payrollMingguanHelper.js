const { Op } = require("sequelize");
const PayrollMingguanPeriode = require("../model/hr/payroll/payrollMingguanPeriodeModel");
const PayrollMingguan = require("../model/hr/payroll/payrollMingguanModel");
const Karyawan = require("../model/hr/karyawanModel");

const TIPE_PENGGAJIAN = ["bulanan", "mingguan"];
const TIPE_KARYAWAN = ["staff", "produksi"];

// wajib = true: kedua tipe harus diisi. wajib = false: boleh kosong, tapi kalau diisi harus valid.
// return pesan error, atau null kalau valid
const validasiTipePayroll = (tipe_penggajian, tipe_karyawan, wajib = true) => {
  if (wajib && (!tipe_penggajian || !tipe_karyawan)) {
    return "tipe_penggajian dan tipe_karyawan wajib diisi";
  }
  if (tipe_penggajian && !TIPE_PENGGAJIAN.includes(tipe_penggajian)) {
    return `tipe_penggajian harus salah satu dari: ${TIPE_PENGGAJIAN.join(", ")}`;
  }
  if (tipe_karyawan && !TIPE_KARYAWAN.includes(tipe_karyawan)) {
    return `tipe_karyawan harus salah satu dari: ${TIPE_KARYAWAN.join(", ")}`;
  }
  return null;
};

// periode yang beririsan tanggalnya DAN tipenya sama.
// periode lama (tipe NULL) dianggap berlaku untuk semua tipe, jadi ikut bentrok.
const cariPeriodeBentrok = ({ periode_dari, periode_sampai, tipe_penggajian, tipe_karyawan }) =>
  PayrollMingguanPeriode.findOne({
    where: {
      periode_dari: { [Op.lte]: periode_sampai },
      periode_sampai: { [Op.gte]: periode_dari },
      [Op.and]: [
        { [Op.or]: [{ tipe_penggajian }, { tipe_penggajian: null }] },
        { [Op.or]: [{ tipe_karyawan }, { tipe_karyawan: null }] },
      ],
    },
  });

// karyawan yang sudah masuk payroll lain di periode yang beririsan.
// menangkap kasus karyawan pindah tipe, sehingga bisa terbayar di 2 pengajuan berbeda tipe.
const cariKaryawanSudahDibayar = async ({ periode_dari, periode_sampai, ids_karyawan }) => {
  if (!ids_karyawan.length) return [];
  return PayrollMingguan.findAll({
    attributes: ["id_karyawan", "id_payroll_periode", "periode_dari", "periode_sampai"],
    where: {
      id_karyawan: { [Op.in]: ids_karyawan },
      periode_dari: { [Op.lte]: periode_sampai },
      periode_sampai: { [Op.gte]: periode_dari },
    },
    include: [{ model: Karyawan, as: "karyawan", attributes: ["name"] }],
  });
};

module.exports = {
  TIPE_PENGGAJIAN,
  TIPE_KARYAWAN,
  validasiTipePayroll,
  cariPeriodeBentrok,
  cariKaryawanSudahDibayar,
};
