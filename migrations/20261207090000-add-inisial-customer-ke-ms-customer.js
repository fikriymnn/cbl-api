"use strict";

// inisial customer 3 huruf, dipakai di nomor standar warna (CT-SLS001/CBL/1226).
// unik supaya nomor urut per customer tidak bentrok. NULL boleh lebih dari satu.
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("ms_customer", "inisial_customer", {
      type: Sequelize.STRING(3),
      allowNull: true,
      after: "nama_customer",
    });
    await queryInterface.addIndex("ms_customer", ["inisial_customer"], {
      name: "uq_ms_customer_inisial_customer",
      unique: true,
    });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex(
      "ms_customer",
      "uq_ms_customer_inisial_customer",
    );
    await queryInterface.removeColumn("ms_customer", "inisial_customer");
  },
};
