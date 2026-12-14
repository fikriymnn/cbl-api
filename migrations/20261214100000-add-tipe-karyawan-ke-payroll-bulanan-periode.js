"use strict";

// pengajuan payroll bulanan dipisah per tipe_karyawan (staff / produksi),
// sama seperti payroll mingguan. Tidak ada tipe_penggajian: semuanya bulanan.
// baris lama dibiarkan NULL = periode untuk semua tipe (tetap bentrok dengan tipe apapun).
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(
        "payroll_bulanan_periode",
        "tipe_karyawan",
        { type: Sequelize.STRING(20), allowNull: true, after: "periode_sampai" },
        { transaction },
      );
      await queryInterface.addIndex(
        "payroll_bulanan_periode",
        ["tipe_karyawan", "periode_dari"],
        { name: "idx_payroll_bulanan_periode_tipe", transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeIndex(
        "payroll_bulanan_periode",
        "idx_payroll_bulanan_periode_tipe",
        { transaction },
      );
      await queryInterface.removeColumn("payroll_bulanan_periode", "tipe_karyawan", { transaction });
    });
  },
};
