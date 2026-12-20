"use strict";

// BOM yang dibuat dari template: simpan template + versi yang dipakai dan qty
// pcs-nya, supaya BOM lama tetap bisa ditelusuri walaupun template berubah
// dan bisa dihitung ulang saat JO di-update.
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(
        "bom",
        "id_bom_template",
        { type: Sequelize.INTEGER, allowNull: true, after: "id_io_mounting" },
        { transaction },
      );
      await queryInterface.addColumn(
        "bom",
        "versi_template",
        { type: Sequelize.INTEGER, allowNull: true, after: "id_bom_template" },
        { transaction },
      );
      // manual | jo
      await queryInterface.addColumn(
        "bom",
        "sumber",
        {
          type: Sequelize.STRING(20),
          allowNull: true,
          defaultValue: "manual",
          after: "versi_template",
        },
        { transaction },
      );
      await queryInterface.addColumn(
        "bom",
        "qty_pcs",
        { type: Sequelize.FLOAT, allowNull: true, after: "sumber" },
        { transaction },
      );
      await queryInterface.addIndex("bom", ["id_bom_template"], {
        name: "idx_bom_id_bom_template",
        transaction,
      });
      await queryInterface.addIndex("bom", ["id_jo", "sumber"], {
        name: "idx_bom_id_jo_sumber",
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeIndex("bom", "idx_bom_id_jo_sumber", {
        transaction,
      });
      await queryInterface.removeIndex("bom", "idx_bom_id_bom_template", {
        transaction,
      });
      for (const kolom of ["qty_pcs", "sumber", "versi_template", "id_bom_template"])
        await queryInterface.removeColumn("bom", kolom, { transaction });
    });
  },
};
