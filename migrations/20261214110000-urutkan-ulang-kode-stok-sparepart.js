"use strict";

// Kode stok sparepart dinomori ulang ke format baru SPRT-00001 (5 digit),
// urut dari id terkecil. Format lama ("SPRT - 000395", ada yang dobel / tidak urut)
// diganti semua.
//
// ms_sparepart (sparepart terpasang di mesin) menyimpan SALINAN teks kode stok
// (tanpa id_stok_sparepart), jadi ikut diganti. Pasangannya dicari lewat kode lama;
// kalau kode lama dobel di stok: pilih yang nama_sparepart sama, lalu id_mesin sama,
// lalu id stok terkecil.
//
// Kode lama disimpan di tabel backup_kode_sparepart supaya down bisa mengembalikan.

const BACKUP = "backup_kode_sparepart";
const PREFIX = "SPRT-";
const DIGIT = 5;

const norm = (v) => String(v == null ? "" : v).trim().toLowerCase();

const kodeBaru = (urutan) => `${PREFIX}${String(urutan).padStart(DIGIT, "0")}`;

// pilih stok pasangan sebuah baris ms_sparepart dari kandidat ber-kode lama sama
const pilihStok = (kandidat, ms) => {
  let sisa = kandidat;
  const samaNama = sisa.filter((s) => norm(s.nama_sparepart) === norm(ms.nama_sparepart));
  if (samaNama.length) sisa = samaNama;
  const samaMesin = sisa.filter((s) => s.id_mesin != null && Number(s.id_mesin) === Number(ms.id_mesin));
  if (samaMesin.length) sisa = samaMesin;
  return sisa.reduce((min, s) => (Number(s.id) < Number(min.id) ? s : min), sisa[0]);
};

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const db = queryInterface.sequelize;

    // DDL di luar transaction (CREATE TABLE = implicit commit di MySQL/MariaDB)
    await db.query(
      `CREATE TABLE IF NOT EXISTS ${BACKUP} (
         tabel VARCHAR(50) NOT NULL,
         id_baris INT NOT NULL,
         kode_lama VARCHAR(255) NULL,
         kode_baru VARCHAR(255) NULL,
         PRIMARY KEY (tabel, id_baris)
       )`
    );

    await db.transaction(async (transaction) => {
      const q = (sql, replacements) =>
        db.query(sql, { replacements, transaction, type: db.QueryTypes.SELECT });
      const jalankan = (sql, replacements) => db.query(sql, { replacements, transaction });

      const [{ n }] = await q(`SELECT COUNT(*) AS n FROM ${BACKUP}`);
      if (Number(n) > 0) {
        throw new Error(
          `${BACKUP} sudah berisi data: kode sparepart sudah pernah dinomori ulang. Jalankan down dulu kalau mau mengulang.`
        );
      }

      const stok = await q(
        `SELECT id, kode, nama_sparepart, id_mesin FROM stok_sparepart ORDER BY id FOR UPDATE`
      );
      const ms = await q(
        `SELECT id, kode, nama_sparepart, id_mesin FROM ms_sparepart ORDER BY id FOR UPDATE`
      );

      const baruByStokId = new Map();
      const stokByKodeLama = new Map();
      stok.forEach((s, i) => {
        baruByStokId.set(Number(s.id), kodeBaru(i + 1));
        const k = norm(s.kode);
        if (!k) return;
        if (!stokByKodeLama.has(k)) stokByKodeLama.set(k, []);
        stokByKodeLama.get(k).push(s);
      });

      const perubahan = [];
      for (const s of stok) {
        perubahan.push({ tabel: "stok_sparepart", id: s.id, lama: s.kode, baru: baruByStokId.get(Number(s.id)) });
      }
      const msTidakCocok = [];
      for (const m of ms) {
        const kandidat = stokByKodeLama.get(norm(m.kode));
        if (!kandidat) {
          if (m.kode) msTidakCocok.push(`${m.id}:${m.kode}`);
          continue; // tidak ada pasangan di stok: biarkan
        }
        const s = pilihStok(kandidat, m);
        perubahan.push({ tabel: "ms_sparepart", id: m.id, lama: m.kode, baru: baruByStokId.get(Number(s.id)) });
      }

      for (const p of perubahan) {
        await jalankan(
          `INSERT INTO ${BACKUP} (tabel, id_baris, kode_lama, kode_baru) VALUES (:tabel, :id, :lama, :baru)`,
          p
        );
        await jalankan(`UPDATE ${p.tabel} SET kode = :baru WHERE id = :id`, p);
      }

      const jumlahMs = perubahan.filter((p) => p.tabel === "ms_sparepart").length;
      console.log(
        `[kode sparepart] stok_sparepart: ${stok.length} dinomori ulang (SPRT-00001 s/d ${kodeBaru(stok.length)}), ms_sparepart: ${jumlahMs} ikut diganti`
      );
      if (msTidakCocok.length) {
        console.log(`[kode sparepart] ms_sparepart tanpa pasangan di stok (dibiarkan): ${msTidakCocok.join(", ")}`);
      }
    });
  },

  async down(queryInterface) {
    const db = queryInterface.sequelize;
    const [ada] = await db.query(`SHOW TABLES LIKE '${BACKUP}'`);
    if (!ada.length) return;

    await db.transaction(async (transaction) => {
      for (const tabel of ["stok_sparepart", "ms_sparepart"]) {
        await db.query(
          `UPDATE ${tabel} t
             JOIN ${BACKUP} b ON b.tabel = :tabel AND b.id_baris = t.id
              SET t.kode = b.kode_lama`,
          { replacements: { tabel }, transaction }
        );
      }
    });
    await db.query(`DROP TABLE ${BACKUP}`);
  },
};
