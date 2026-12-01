"use strict";

// Konversi tabel QC inspeksi dari latin1 ke utf8mb4.
// Penyebab: nama produk dari IO bisa berisi karakter di luar latin1
// (contoh: "... 500μG CP ..." -> μ = U+03BC) sehingga saat start produksi,
// pembuatan inspeksi otomatis gagal:
// "Incorrect string value '\xCE\xBCG CP...' for column cs_inspeksi_potong.item".
// Start produksi membuat inspeksi potong/cetak/coating/pond/lem/ampar lem/
// rabut/barang rusak/lipat, jadi seluruh grup cs_inspeksi_* dikonversi sekaligus
// (lanjutan dari migration 20261125090000 untuk tabel jadwal produksi).
//
// Sudah dicek di DB: tidak ada index/FK di kolom teks, total varchar per tabel
// maks ~20KB dalam utf8mb4 (< 64KB), semua InnoDB Dynamic -> CONVERT TO aman.
// Tabel cs_* yang sudah utf8mb4 tidak dimasukkan.
const TABLES = [
  "cs_incoming_outsourcing",
  "cs_incoming_outsourcing_result",
  "cs_inspeksi_ampar_lem",
  "cs_inspeksi_ampar_lem_defect",
  "cs_inspeksi_ampar_lem_periode_defect_deparment",
  "cs_inspeksi_ampar_lem_point",
  "cs_inspeksi_bahan",
  "cs_inspeksi_bahan_result",
  "cs_inspeksi_barang_rusak",
  "cs_inspeksi_barang_rusak_defect",
  "cs_inspeksi_barang_rusak_defect_v2",
  "cs_inspeksi_barang_rusak_point_v2",
  "cs_inspeksi_barang_rusak_v2",
  "cs_inspeksi_cetak",
  "cs_inspeksi_cetak_awal",
  "cs_inspeksi_cetak_awal_point",
  "cs_inspeksi_cetak_periode",
  "cs_inspeksi_cetak_periode_defect",
  "cs_inspeksi_cetak_periode_defect_deparment",
  "cs_inspeksi_cetak_periode_point",
  "cs_inspeksi_chemical",
  "cs_inspeksi_chemical_point",
  "cs_inspeksi_coating",
  "cs_inspeksi_coating_result_awal",
  "cs_inspeksi_coating_result_periode",
  "cs_inspeksi_coating_result_point_periode",
  "cs_inspeksi_coating_result_point_periode_department",
  "cs_inspeksi_coating_sub_awal",
  "cs_inspeksi_coating_sub_periode",
  "cs_inspeksi_final",
  "cs_inspeksi_final_point",
  "cs_inspeksi_final_sub",
  "cs_inspeksi_kelengkapan_plate",
  "cs_inspeksi_lem",
  "cs_inspeksi_lem_awal",
  "cs_inspeksi_lem_awal_point",
  "cs_inspeksi_lem_periode",
  "cs_inspeksi_lem_periode_defect",
  "cs_inspeksi_lem_periode_defect_deparment",
  "cs_inspeksi_lem_periode_point",
  "cs_inspeksi_lipat",
  "cs_inspeksi_lipat_point",
  "cs_inspeksi_lipat_result",
  "cs_inspeksi_outsourcing_bj",
  "cs_inspeksi_outsourcing_bj_point",
  "cs_inspeksi_outsourcing_bj_sub",
  "cs_inspeksi_pond",
  "cs_inspeksi_pond_awal",
  "cs_inspeksi_pond_awal_point",
  "cs_inspeksi_pond_periode",
  "cs_inspeksi_pond_periode_defect",
  "cs_inspeksi_pond_periode_defect_deparment",
  "cs_inspeksi_pond_periode_point",
  "cs_inspeksi_potong",
  "cs_inspeksi_potong_result",
  "cs_inspeksi_pra_plate",
  "cs_inspeksi_pra_plate_result",
  "cs_inspeksi_pre_press",
  "cs_inspeksi_rabut",
  "cs_inspeksi_rabut_defect",
  "cs_inspeksi_rabut_periode_defect_deparment",
  "cs_inspeksi_rabut_point",
  "cs_master_inspeksi_barang_rusak_sebagian",
  "cs_master_inspeksi_cetak_department_defect",
  "cs_master_inspeksi_coating_periode_defect",
  "cs_master_inspeksi_final_point",
  "cs_master_inspeksi_final_sub",
  "cs_master_inspeksi_outsourcing_bj_point",
  "cs_master_inspeksi_sampling_rabut_defect",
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
