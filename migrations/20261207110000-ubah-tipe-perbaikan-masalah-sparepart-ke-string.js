"use strict";

// tipe_perbaikan berisi "ganti" / "service", tapi kolomnya dibuat DATETIME sehingga
// insert dari analisis tiket MTC gagal ("Incorrect datetime value"). Ubah ke VARCHAR.
// Data lama di kolom ini semuanya NULL, jadi aman.
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.changeColumn("masalah_sparepart", "tipe_perbaikan", {
      type: Sequelize.STRING(20),
      allowNull: true,
    });
  },

  async down(queryInterface, Sequelize) {
    // isi teks tidak bisa dikonversi ke DATETIME, kosongkan dulu
    await queryInterface.sequelize.query(
      "UPDATE masalah_sparepart SET tipe_perbaikan = NULL",
    );
    await queryInterface.changeColumn("masalah_sparepart", "tipe_perbaikan", {
      type: Sequelize.DATE,
      allowNull: true,
    });
  },
};
