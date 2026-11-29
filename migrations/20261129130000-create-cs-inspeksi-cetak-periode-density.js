"use strict";

// density per warna di setiap pengecekan periode cetak (opsional)
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(
      "cs_inspeksi_cetak_periode_density",
      {
        id: {
          type: Sequelize.INTEGER,
          autoIncrement: true,
          primaryKey: true,
          allowNull: false,
        },
        id_inspeksi_cetak_periode_point: {
          type: Sequelize.INTEGER,
          allowNull: false,
        },
        color_name: { type: Sequelize.STRING(100), allowNull: false },
        density: { type: Sequelize.DOUBLE, allowNull: false },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      },
      { charset: "utf8mb4", collate: "utf8mb4_unicode_ci" },
    );

    await queryInterface.addIndex(
      "cs_inspeksi_cetak_periode_density",
      ["id_inspeksi_cetak_periode_point"],
      { name: "idx_cs_inspeksi_cetak_periode_density_point" },
    );
  },

  async down(queryInterface) {
    await queryInterface.dropTable("cs_inspeksi_cetak_periode_density");
  },
};
