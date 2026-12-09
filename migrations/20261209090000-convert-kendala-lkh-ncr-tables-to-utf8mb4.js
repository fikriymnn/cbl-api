"use strict";

// Konversi tabel kendala LKH + NCR dari latin1 ke utf8mb4.
// Penyebab: nama produk dari IO bisa berisi karakter di luar latin1
// (contoh: "... 500μG CP ..." -> μ = U+03BC) sehingga saat isi kendala di
// produksi LKH gagal:
// "Incorrect string value '\xCE\xBCG CP...' for column kendala_lkh.nama_produk".
// Alur isi kendala menulis ke kendala_lkh, kendala_lkh_department,
// kendala_lkh_tiket, lalu createNcrFrekuensi menulis ke ncr_tiket,
// ncr_Department, ncr_ketidaksesuaian -> semuanya dikonversi sekaligus
// (lanjutan dari migration 20261125090000 & 20261201090000).
//
// Sudah dicek di DB: FK hanya di kolom INT, tidak ada index di kolom teks,
// total varchar per tabel maks ~16KB dalam utf8mb4 (< 64KB), semua InnoDB
// Dynamic -> CONVERT TO aman.
const TABLES = [
  "kendala_lkh",
  "kendala_lkh_department",
  "kendala_lkh_tiket",
  "ncr_tiket",
  "ncr_Department",
  "ncr_ketidaksesuaian",
];

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    for (const table of TABLES) {
      await queryInterface.sequelize.query(
        `ALTER TABLE \`${table}\` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
      );
    }
  },

  // Catatan: down akan GAGAL (strict mode) jika sudah ada data dengan karakter
  // di luar latin1 (mis. μ). Bersihkan/ubah data tersebut dulu sebelum undo.
  async down(queryInterface) {
    for (const table of [...TABLES].reverse()) {
      await queryInterface.sequelize.query(
        `ALTER TABLE \`${table}\` CONVERT TO CHARACTER SET latin1 COLLATE latin1_swedish_ci`,
      );
    }
  },
};
