"use strict";

// Template BOM per IO mounting: susunan item tanpa qty. Qty dihitung saat
// preview / pembuatan JO dari qty pcs + ukuran mounting. Satu baris header
// per versi; template yang sedang berlaku = status "approved".
const OPSI = { charset: "utf8mb4", collate: "utf8mb4_unicode_ci" };

const kolomDasar = (Sequelize) => ({
  id: {
    type: Sequelize.INTEGER,
    autoIncrement: true,
    primaryKey: true,
    allowNull: false,
  },
});

const waktu = (Sequelize) => ({
  createdAt: { type: Sequelize.DATE, allowNull: false },
  updatedAt: { type: Sequelize.DATE, allowNull: false },
});

// kolom FK ke header template, ikut terhapus jika header dihapus
const keTemplate = (Sequelize) => ({
  type: Sequelize.INTEGER,
  allowNull: false,
  references: { model: "bom_template", key: "id" },
  onUpdate: "CASCADE",
  onDelete: "CASCADE",
});

// tabel isi template: [nama tabel, kolom]
const tabelIsi = (Sequelize) => [
  [
    "bom_template_kertas",
    {
      id_kertas: { type: Sequelize.INTEGER, allowNull: true },
      nama_kertas: { type: Sequelize.STRING, allowNull: true },
      tipe: { type: Sequelize.STRING, allowNull: true },
      is_selected: { type: Sequelize.BOOLEAN, allowNull: true },
    },
  ],
  [
    "bom_template_tinta",
    {
      warna_tinta: { type: Sequelize.STRING, allowNull: true },
      id_jenis_tinta: { type: Sequelize.INTEGER, allowNull: true },
      id_jenis_kertas: { type: Sequelize.INTEGER, allowNull: true },
      id_jenis_warna_tinta: { type: Sequelize.INTEGER, allowNull: true },
      jenis_mesin_cetak: { type: Sequelize.STRING, allowNull: true },
      area_cetak: { type: Sequelize.FLOAT, allowNull: true },
    },
  ],
  [
    "bom_template_corrugated",
    {
      id_corrugated: { type: Sequelize.INTEGER, allowNull: true },
      nama_corrugated: { type: Sequelize.STRING, allowNull: true },
      isi_per_pack: { type: Sequelize.FLOAT, allowNull: true },
      tipe: { type: Sequelize.STRING, allowNull: true },
      is_selected: { type: Sequelize.BOOLEAN, allowNull: true },
    },
  ],
  [
    "bom_template_poliban",
    {
      id_item_poliban: { type: Sequelize.INTEGER, allowNull: true },
      nama_item_poliban: { type: Sequelize.STRING, allowNull: true },
      item_poliban: { type: Sequelize.STRING, allowNull: true },
      isi_satu_ikat: { type: Sequelize.FLOAT, allowNull: true },
      lembar_poliban: { type: Sequelize.FLOAT, allowNull: true },
      tipe: { type: Sequelize.STRING, allowNull: true },
      is_selected: { type: Sequelize.BOOLEAN, allowNull: true },
    },
  ],
  [
    "bom_template_coating",
    {
      id_coating: { type: Sequelize.INTEGER, allowNull: true },
      id_brand: { type: Sequelize.INTEGER, allowNull: true },
      nama_coating: { type: Sequelize.STRING, allowNull: true },
      nama_brand: { type: Sequelize.STRING, allowNull: true },
      tipe_coating: { type: Sequelize.STRING, allowNull: true },
      // UV_WB | VARNISH_DOFF
      rumus_coating: { type: Sequelize.STRING, allowNull: true },
      tipe: { type: Sequelize.STRING, allowNull: true },
      is_selected: { type: Sequelize.BOOLEAN, allowNull: true },
    },
  ],
  [
    "bom_template_lem",
    {
      id_lem: { type: Sequelize.INTEGER, allowNull: true },
      nama_lem: { type: Sequelize.STRING, allowNull: true },
      // LOCK_BOTTOM | LEM_SAMPING | FOUR_CORNER | SAMPING_LOCK_BOTTOM |
      // SIX_CORNER | UJUNG_LOCK_BOTTOM
      rumus_lem: { type: Sequelize.STRING, allowNull: true },
      tipe: { type: Sequelize.STRING, allowNull: true },
      is_selected: { type: Sequelize.BOOLEAN, allowNull: true },
    },
  ],
  [
    "bom_template_lain_lain",
    {
      nama_item: { type: Sequelize.STRING, allowNull: true },
      // qty tetap, disalin apa adanya ke BOM (tidak dikali qty pcs)
      qty: { type: Sequelize.FLOAT, allowNull: true },
    },
  ],
];

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(
      "bom_template",
      {
        ...kolomDasar(Sequelize),
        id_io_mounting: {
          type: Sequelize.INTEGER,
          allowNull: false,
          references: { model: "io_mounting", key: "id" },
          onUpdate: "CASCADE",
          onDelete: "RESTRICT",
        },
        // salinan data IO / mounting untuk list & rekap
        id_io: { type: Sequelize.INTEGER, allowNull: true },
        no_io: { type: Sequelize.STRING, allowNull: true },
        nama_mounting: { type: Sequelize.STRING, allowNull: true },
        customer: { type: Sequelize.STRING, allowNull: true },
        produk: { type: Sequelize.STRING, allowNull: true },
        versi: { type: Sequelize.INTEGER, allowNull: false },
        // draft | requested | approved | rejected | diganti
        status: {
          type: Sequelize.STRING(20),
          allowNull: false,
          defaultValue: "draft",
        },
        note_reject: { type: Sequelize.STRING, allowNull: true },
        // IO mounting berubah (kertas / coating / lem / warna) setelah approve
        perlu_dicek: {
          type: Sequelize.BOOLEAN,
          allowNull: false,
          defaultValue: false,
        },
        alasan_perlu_dicek: { type: Sequelize.STRING, allowNull: true },
        id_create: { type: Sequelize.INTEGER, allowNull: true },
        id_approve: { type: Sequelize.INTEGER, allowNull: true },
        tgl_approve: { type: Sequelize.DATE, allowNull: true },
        is_active: {
          type: Sequelize.BOOLEAN,
          allowNull: false,
          defaultValue: true,
        },
        ...waktu(Sequelize),
      },
      OPSI,
    );
    await queryInterface.addIndex("bom_template", ["id_io_mounting", "status"], {
      name: "idx_bom_template_mounting_status",
    });
    await queryInterface.addIndex(
      "bom_template",
      ["id_io_mounting", "versi"],
      { name: "uq_bom_template_mounting_versi", unique: true },
    );

    for (const [nama, kolom] of tabelIsi(Sequelize)) {
      await queryInterface.createTable(
        nama,
        {
          ...kolomDasar(Sequelize),
          id_bom_template: keTemplate(Sequelize),
          ...kolom,
          ...waktu(Sequelize),
        },
        OPSI,
      );
      await queryInterface.addIndex(nama, ["id_bom_template"], {
        name: `idx_${nama}_template`,
      });
    }

    await queryInterface.createTable(
      "bom_template_tinta_detail",
      {
        ...kolomDasar(Sequelize),
        id_bom_template_tinta: {
          type: Sequelize.INTEGER,
          allowNull: false,
          references: { model: "bom_template_tinta", key: "id" },
          onUpdate: "CASCADE",
          onDelete: "CASCADE",
        },
        id_item_tinta: { type: Sequelize.INTEGER, allowNull: true },
        nama_item_tinta: { type: Sequelize.STRING, allowNull: true },
        persentase_tinta: { type: Sequelize.FLOAT, allowNull: true },
        ...waktu(Sequelize),
      },
      OPSI,
    );
    await queryInterface.addIndex(
      "bom_template_tinta_detail",
      ["id_bom_template_tinta"],
      { name: "idx_bom_template_tinta_detail_tinta" },
    );

    // histori aksi: create | update | versi baru | request | approve |
    // reject | perlu dicek | sudah dicek
    await queryInterface.createTable(
      "bom_template_user_action",
      {
        ...kolomDasar(Sequelize),
        id_bom_template: keTemplate(Sequelize),
        id_user: { type: Sequelize.INTEGER, allowNull: true },
        status: { type: Sequelize.STRING(30), allowNull: false },
        note: { type: Sequelize.STRING, allowNull: true },
        ...waktu(Sequelize),
      },
      OPSI,
    );
    await queryInterface.addIndex("bom_template_user_action", ["id_bom_template"], {
      name: "idx_bom_template_user_action_template",
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable("bom_template_user_action");
    await queryInterface.dropTable("bom_template_tinta_detail");
    for (const [nama] of [...tabelIsi(Sequelize)].reverse())
      await queryInterface.dropTable(nama);
    await queryInterface.dropTable("bom_template");
  },
};
