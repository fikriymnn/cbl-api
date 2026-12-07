"use strict";

// log pengurangan umur sparepart dari finish LKH: sumber LKH + rincian qty,
// supaya satu LKH tidak mengurangi umur dua kali (finish ulang hanya selisihnya)
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const kolom = {
        id_jo: Sequelize.INTEGER,
        no_jo: Sequelize.STRING,
        id_produksi_lkh: Sequelize.INTEGER,
        id_produksi_lkh_proses: Sequelize.INTEGER,
        id_mesin_tahapan: Sequelize.INTEGER,
        baik: Sequelize.INTEGER,
        rusak_sebagian: Sequelize.INTEGER,
        rusak_total: Sequelize.INTEGER,
      };
      for (const [nama, type] of Object.entries(kolom)) {
        await queryInterface.addColumn(
          "kurang_umur_mesin",
          nama,
          { type, allowNull: true },
          { transaction },
        );
      }
      await queryInterface.addIndex("kurang_umur_mesin", ["id_produksi_lkh"], {
        name: "idx_kurang_umur_mesin_id_produksi_lkh",
        transaction,
      });
      await queryInterface.addIndex("kurang_umur_mesin", ["id_jo"], {
        name: "idx_kurang_umur_mesin_id_jo",
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeIndex(
        "kurang_umur_mesin",
        "idx_kurang_umur_mesin_id_jo",
        { transaction },
      );
      await queryInterface.removeIndex(
        "kurang_umur_mesin",
        "idx_kurang_umur_mesin_id_produksi_lkh",
        { transaction },
      );
      for (const nama of [
        "id_jo",
        "no_jo",
        "id_produksi_lkh",
        "id_produksi_lkh_proses",
        "id_mesin_tahapan",
        "baik",
        "rusak_sebagian",
        "rusak_total",
      ]) {
        await queryInterface.removeColumn("kurang_umur_mesin", nama, {
          transaction,
        });
      }
    });
  },
};
