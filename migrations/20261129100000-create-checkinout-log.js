"use strict";

// log setiap add / update / delete data checkinout lewat API.
// dipisah dari tabel checkinout supaya tidak mengganggu data mesin fingerprint.
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(
      "checkinout_log",
      {
        id: {
          type: Sequelize.INTEGER,
          autoIncrement: true,
          primaryKey: true,
          allowNull: false,
        },
        // add | update | delete
        action: { type: Sequelize.STRING(10), allowNull: false },
        note: { type: Sequelize.TEXT, allowNull: false },

        // data checkinout yang di-action (karyawan pemilik absen)
        userid: { type: Sequelize.INTEGER, allowNull: true },
        // nilai sebelum action (NULL untuk add)
        checktime_lama: { type: Sequelize.DATE, allowNull: true },
        checktype_lama: { type: Sequelize.STRING(5), allowNull: true },
        // nilai sesudah action (NULL untuk delete)
        checktime_baru: { type: Sequelize.DATE, allowNull: true },
        checktype_baru: { type: Sequelize.STRING(5), allowNull: true },

        // user yang melakukan action
        id_user: { type: Sequelize.INTEGER, allowNull: true },
        id_karyawan_user: { type: Sequelize.INTEGER, allowNull: true },
        nama_user: { type: Sequelize.STRING, allowNull: true },
        ip_address: { type: Sequelize.STRING(64), allowNull: true },
        user_agent: { type: Sequelize.STRING(255), allowNull: true },

        // waktu action
        createdAt: { type: Sequelize.DATE, allowNull: false },
      },
      { charset: "utf8mb4", collate: "utf8mb4_unicode_ci" },
    );

    await queryInterface.addIndex("checkinout_log", ["userid", "checktime_lama"], {
      name: "idx_checkinout_log_userid_checktime_lama",
    });
    await queryInterface.addIndex("checkinout_log", ["createdAt"], {
      name: "idx_checkinout_log_created_at",
    });
    await queryInterface.addIndex("checkinout_log", ["id_user"], {
      name: "idx_checkinout_log_id_user",
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable("checkinout_log");
  },
};
