"use strict";

// histori alur inspeksi final: submit QC, approve / reject atasan, reject FG.
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(
      "cs_inspeksi_final_history",
      {
        id: {
          type: Sequelize.INTEGER,
          autoIncrement: true,
          primaryKey: true,
          allowNull: false,
        },
        id_inspeksi_final: { type: Sequelize.INTEGER, allowNull: false },
        // submit | approve | reject | reject fg
        aksi: { type: Sequelize.STRING(20), allowNull: false },
        // hasil inspeksi saat aksi: bisa kirim / tidak bisa di kirim
        status_inspeksi: { type: Sequelize.STRING(50), allowNull: true },
        note: { type: Sequelize.TEXT, allowNull: true },
        // user yang melakukan aksi
        id_user: { type: Sequelize.INTEGER, allowNull: true },
        // incoming barang jadi yang dibuat (approve) / yang di-reject (reject fg)
        id_incoming_barang_jadi: { type: Sequelize.INTEGER, allowNull: true },
        // JSON isi inspeksi (header + point + sub) saat submit, supaya isi
        // sebelum direvisi tetap tersimpan
        data_snapshot: { type: Sequelize.TEXT("long"), allowNull: true },
        createdAt: { type: Sequelize.DATE, allowNull: false },
      },
      { charset: "utf8mb4", collate: "utf8mb4_unicode_ci" },
    );

    await queryInterface.addIndex(
      "cs_inspeksi_final_history",
      ["id_inspeksi_final", "createdAt"],
      { name: "idx_cs_inspeksi_final_history_final" },
    );
  },

  async down(queryInterface) {
    await queryInterface.dropTable("cs_inspeksi_final_history");
  },
};
