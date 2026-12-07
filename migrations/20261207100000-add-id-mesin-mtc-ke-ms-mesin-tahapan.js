"use strict";

// pemetaan mesin produksi (ms_mesin_tahapan) ke mesin maintenance (ms_mesin).
// dipakai untuk mengurangi umur sparepart dari hasil LKH. NULL = tidak mengurangi apa pun.
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("ms_mesin_tahapan", "id_mesin_mtc", {
      type: Sequelize.INTEGER,
      allowNull: true,
      after: "nama_mesin",
    });
    await queryInterface.addIndex("ms_mesin_tahapan", ["id_mesin_mtc"], {
      name: "idx_ms_mesin_tahapan_id_mesin_mtc",
    });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex(
      "ms_mesin_tahapan",
      "idx_ms_mesin_tahapan_id_mesin_mtc",
    );
    await queryInterface.removeColumn("ms_mesin_tahapan", "id_mesin_mtc");
  },
};
