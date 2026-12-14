"use strict";

// Tujuan tiket diganti dari department (ms_department) ke divisi (ms_divisi).
// Alur: ms_kode_produksi.target_divisi -> tiket maintenance / kendala LKH ->
// NCR -> CAPA.
//
// Kolom department lama TIDAK di-rename: id department lama tidak sama dengan
// id divisi (mis. id 11 = "persiapan" di data lama, = "Maintenance" di
// ms_divisi), jadi rename akan membuat data lama terbaca sebagai divisi yang
// salah. Kolom department dibiarkan sebagai histori, kolom divisi ditambahkan.
// Data lama tidak dikonversi; target_divisi di master diisi ulang oleh user.
// NCR dari inspeksi QC masih memakai department (belum ikut diganti).
const TABEL_TIKET = [
  { table: "ticket_mtc_department", after: "department", index: false },
  { table: "kendala_lkh_department", after: "department", index: false },
  { table: "kendala_lkh_tiket", after: "department", index: true },
  { table: "ncr_Department", after: "department", index: true },
  { table: "capa_tiket", after: "department", index: true },
];

const namaIndex = (table) => `idx_${table.toLowerCase()}_id_divisi`;

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("ms_kode_produksi", "target_divisi", {
      type: Sequelize.JSON,
      allowNull: true,
      after: "target_department",
    });

    for (const { table, after, index } of TABEL_TIKET) {
      await queryInterface.addColumn(table, "id_divisi", {
        type: Sequelize.INTEGER,
        allowNull: true,
        after,
      });
      await queryInterface.addColumn(table, "divisi", {
        type: Sequelize.STRING,
        allowNull: true,
        after: "id_divisi",
      });
      // dipakai filter ?id_divisi= di list tiket kendala, NCR, dan CAPA
      if (index)
        await queryInterface.addIndex(table, ["id_divisi"], {
          name: namaIndex(table),
        });
    }
  },

  async down(queryInterface) {
    for (const { table, index } of [...TABEL_TIKET].reverse()) {
      if (index) await queryInterface.removeIndex(table, namaIndex(table));
      await queryInterface.removeColumn(table, "divisi");
      await queryInterface.removeColumn(table, "id_divisi");
    }
    await queryInterface.removeColumn("ms_kode_produksi", "target_divisi");
  },
};
