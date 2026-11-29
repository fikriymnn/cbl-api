"use strict";

// pengajuan payroll mingguan dipisah per tipe_penggajian + tipe_karyawan.
// baris lama dibiarkan NULL = periode untuk semua tipe (tetap bentrok dengan tipe apapun).
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(
        "payroll_mingguan_periode",
        "tipe_penggajian",
        { type: Sequelize.STRING(20), allowNull: true, after: "periode_sampai" },
        { transaction },
      );
      await queryInterface.addColumn(
        "payroll_mingguan_periode",
        "tipe_karyawan",
        { type: Sequelize.STRING(20), allowNull: true, after: "tipe_penggajian" },
        { transaction },
      );
      await queryInterface.addIndex(
        "payroll_mingguan_periode",
        ["tipe_penggajian", "tipe_karyawan", "periode_dari"],
        { name: "idx_payroll_mingguan_periode_tipe", transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeIndex(
        "payroll_mingguan_periode",
        "idx_payroll_mingguan_periode_tipe",
        { transaction },
      );
      await queryInterface.removeColumn("payroll_mingguan_periode", "tipe_karyawan", { transaction });
      await queryInterface.removeColumn("payroll_mingguan_periode", "tipe_penggajian", { transaction });
    });
  },
};
