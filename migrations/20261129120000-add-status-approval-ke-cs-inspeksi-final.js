"use strict";

// inspeksi final sekarang perlu approval atasan sebelum masuk incoming barang jadi.
// NULL = belum disubmit / data lama sebelum ada alur approval.
// waiting | approved | rejected (oleh atasan) | rejected fg (oleh incoming barang jadi)
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("cs_inspeksi_final", "status_approval", {
      type: Sequelize.STRING(20),
      allowNull: true,
      after: "status_fg",
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn("cs_inspeksi_final", "status_approval");
  },
};
