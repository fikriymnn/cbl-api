// Perhitungan qty BOM dari template + IO mounting + qty pcs.
//
// Rumus disalin dari frontend (BOMManagementModal.recalculateAllQuantities dan
// tab BOM) supaya hasilnya sama dengan BOM yang dibuat manual. Ini satu-satunya
// tempat rumus BOM di backend: dipakai untuk preview, BOM otomatis saat JO
// dibuat, dan hitung ulang saat JO di-update.
//
// qty = qty pcs yang dikirim frontend (sudah termasuk perkalian isi jika ada).

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const RUMUS_LEM = {
  LOCK_BOTTOM: (k) => k + 2,
  LEM_SAMPING: (k) => k,
  FOUR_CORNER: (k) => k * 4,
  SAMPING_LOCK_BOTTOM: (k) => k + 2,
  SIX_CORNER: (k) => k * 6,
  UJUNG_LOCK_BOTTOM: (k) => k + 2,
};

const RUMUS_COATING = ["UV_WB", "VARNISH_DOFF"];

// Item "NON COATING" / "NON LEM" / "NON POLIBAN" (nama barang di master)
// berarti tidak memakai bahan itu: qty 0. Frontend mengosongkan rumusnya.
const isNon = (nama, jenis) => String(nama || "").toUpperCase().includes(`NON ${jenis}`);
const kosong = (v) => v === null || v === undefined || v === "";

// template: object template (toJSON) berisi bom_kertas, bom_tinta[].tinta_detail,
//   bom_corrugated, bom_poliban, bom_coating, bom_lem, lain_lain
// mounting: baris io_mounting (ukuran_cetak_*_1, ukuran_jadi_tinggi)
// bobotKertas / bobotTinta: Map id -> bobot (master jenis kertas / tinta)
// Hasil: { bom_kertas, bom_tinta, bom_corrugated, bom_poliban, bom_coating,
//          bom_lem, lain_lain, peringatan: [string] }
const hitungBom = ({ template, mounting, qty, bobotKertas, bobotTinta }) => {
  const peringatan = [];
  const poQty = num(qty);

  const bagian1 = num(mounting.ukuran_cetak_bagian_1);
  const isi1 = num(mounting.ukuran_cetak_isi_1);
  const panjang1 = num(mounting.ukuran_cetak_panjang_1);
  const lebar1 = num(mounting.ukuran_cetak_lebar_1);
  const tinggi = num(mounting.ukuran_jadi_tinggi);

  // ── Kertas: ceil(qty / bagian_1 / isi_1) ─────────────────────────────────
  const kertasBisa = bagian1 > 0 && isi1 > 0;
  if ((template.bom_kertas || []).length && !kertasBisa)
    peringatan.push(
      "Kertas: ukuran_cetak_bagian_1 / ukuran_cetak_isi_1 mounting kosong, qty lembar plano 0",
    );
  const qtyLembarPlano = kertasBisa ? Math.ceil(poQty / bagian1 / isi1) : 0;
  const bom_kertas = (template.bom_kertas || []).map((e) => ({
    id_kertas: e.id_kertas,
    nama_kertas: e.nama_kertas,
    tipe: e.tipe,
    is_selected: e.is_selected,
    qty_lembar_plano: qtyLembarPlano,
  }));

  // ── Tinta ────────────────────────────────────────────────────────────────
  // A = (qty / isi_1) * (area_cetak / 100) * panjang_1(m) * lebar_1(m)
  // qty = A * B(bobot kertas) * C(bobot tinta) * M(mesin) * T(toleransi)
  const bom_tinta = (template.bom_tinta || []).map((e) => {
    const isi = isi1 || 1;
    const A =
      (poQty / isi) *
      (num(e.area_cetak) / 100) *
      (panjang1 / 1000) *
      (lebar1 / 1000);

    let B = 1.0;
    if (bobotKertas.has(e.id_jenis_kertas)) B = bobotKertas.get(e.id_jenis_kertas);
    else
      peringatan.push(
        `Tinta ${e.warna_tinta || ""}: jenis kertas ${e.id_jenis_kertas} tidak ada di master, bobot dianggap 1`,
      );
    let C = 1.0;
    if (bobotTinta.has(e.id_jenis_tinta)) C = bobotTinta.get(e.id_jenis_tinta);
    else
      peringatan.push(
        `Tinta ${e.warna_tinta || ""}: jenis tinta ${e.id_jenis_tinta} tidak ada di master, bobot dianggap 1`,
      );
    if (B === 0 || C === 0)
      peringatan.push(`Tinta ${e.warna_tinta || ""}: bobot master 0, qty tinta 0`);

    const M = e.jenis_mesin_cetak === "offset" ? 1.0 : 1.5;
    const sebelum = A * B * C * M;
    const T = sebelum < 10 ? 1.2 : sebelum <= 50 ? 1.1 : 1.05;
    // dibulatkan ke gram lalu jadi Kg (sama dengan frontend)
    const qtyTinta = Math.round(A * B * C * M * T) / 1000;

    return {
      warna_tinta: e.warna_tinta,
      id_jenis_tinta: e.id_jenis_tinta,
      id_jenis_kertas: e.id_jenis_kertas,
      id_jenis_warna_tinta: e.id_jenis_warna_tinta,
      jenis_mesin_cetak: e.jenis_mesin_cetak,
      area_cetak: e.area_cetak,
      qty_tinta: qtyTinta,
      tinta_detail: (e.tinta_detail || []).map((d) => ({
        id_item_tinta: d.id_item_tinta,
        nama_item_tinta: d.nama_item_tinta,
        persentase_tinta: d.persentase_tinta,
        qty_tinta_detail: (qtyTinta * num(d.persentase_tinta)) / 100,
      })),
    };
  });
  if (bom_tinta.length && !(panjang1 > 0 && lebar1 > 0))
    peringatan.push(
      "Tinta: ukuran_cetak_panjang_1 / ukuran_cetak_lebar_1 mounting kosong, qty tinta 0",
    );

  // ── Corrugated: ceil(qty / isi_per_pack) ─────────────────────────────────
  const bom_corrugated = (template.bom_corrugated || []).map((e) => {
    const isi = num(e.isi_per_pack);
    if (!(isi > 0))
      peringatan.push(`Corrugated ${e.nama_corrugated || ""}: isi per pack kosong, qty 0`);
    return {
      id_corrugated: e.id_corrugated,
      nama_corrugated: e.nama_corrugated,
      isi_per_pack: e.isi_per_pack,
      tipe: e.tipe,
      is_selected: e.is_selected,
      qty_corrugated: isi > 0 ? Math.ceil(poQty / isi) : 0,
    };
  });

  // ── Poliban: qty / isi_satu_ikat / lembar_poliban, 2 desimal ─────────────
  const bom_poliban = (template.bom_poliban || []).map((e) => {
    const ikat = num(e.isi_satu_ikat);
    const lembar = num(e.lembar_poliban);
    const bisa = ikat > 0 && lembar > 0;
    const non = isNon(e.nama_item_poliban, "POLIBAN");
    if (!bisa && !non)
      peringatan.push(
        `Poliban ${e.nama_item_poliban || e.item_poliban || ""}: isi satu ikat / lembar kosong, qty 0`,
      );
    return {
      id_item_poliban: e.id_item_poliban,
      nama_item_poliban: e.nama_item_poliban,
      item_poliban: e.item_poliban,
      isi_satu_ikat: e.isi_satu_ikat,
      lembar_poliban: e.lembar_poliban,
      tipe: e.tipe,
      is_selected: e.is_selected,
      qty_poliban: bisa && !non ? Number((poQty / ikat / lembar).toFixed(2)) : 0,
    };
  });

  // ── Coating ──────────────────────────────────────────────────────────────
  // qty_druk = qty / isi_1
  // UV_WB        : ((panjang_1 * lebar_1 / 1.000.000) * qty_druk) / 1000
  // VARNISH_DOFF : qty_druk / 3500
  const coatingBisa = panjang1 > 0 && lebar1 > 0;
  if ((template.bom_coating || []).length && !coatingBisa)
    peringatan.push(
      "Coating: ukuran_cetak_panjang_1 / ukuran_cetak_lebar_1 mounting kosong, qty coating 0",
    );
  const qtyDruk = poQty / (isi1 || 1);
  const bom_coating = (template.bom_coating || []).map((e) => {
    let qtyCoating = 0;
    let uvWb = 0;
    let varnishDoff = 0;
    const non = isNon(e.nama_coating, "COATING") || e.rumus_coating === "NON_COATING";
    if (coatingBisa && !non) {
      if (e.rumus_coating === "UV_WB") {
        qtyCoating = (((panjang1 * lebar1) / 1000000) * qtyDruk) / 1000;
        uvWb = qtyCoating;
      } else if (e.rumus_coating === "VARNISH_DOFF") {
        qtyCoating = qtyDruk / 3500;
        varnishDoff = qtyCoating;
      }
    }
    if (!non && kosong(e.rumus_coating))
      peringatan.push(`Coating ${e.nama_coating || ""}: rumus coating belum dipilih, qty 0`);
    else if (!non && !RUMUS_COATING.includes(e.rumus_coating))
      peringatan.push(
        `Coating ${e.nama_coating || ""}: rumus "${e.rumus_coating}" tidak dikenal, qty 0`,
      );
    return {
      id_coating: e.id_coating,
      id_brand: e.id_brand,
      nama_coating: e.nama_coating,
      nama_brand: e.nama_brand,
      tipe_coating: e.tipe_coating,
      rumus_coating: e.rumus_coating,
      tipe: e.tipe,
      is_selected: e.is_selected,
      qty_coating: qtyCoating,
      uv_wb: uvWb,
      varnish_doff: varnishDoff,
    };
  });

  // ── Lem: konstanta = ukuran_jadi_tinggi / 100; faktor * 0.0001 * qty ─────
  const konstanta = tinggi / 100;
  if ((template.bom_lem || []).length && !(tinggi > 0))
    peringatan.push("Lem: ukuran_jadi_tinggi mounting kosong, qty lem 0");
  const bom_lem = (template.bom_lem || []).map((e) => {
    const non = isNon(e.nama_lem, "LEM");
    const rumus = non ? null : RUMUS_LEM[e.rumus_lem];
    if (!non && kosong(e.rumus_lem))
      peringatan.push(`Lem ${e.nama_lem || ""}: rumus lem belum dipilih, qty 0`);
    else if (!non && !rumus)
      peringatan.push(`Lem ${e.nama_lem || ""}: rumus "${e.rumus_lem}" tidak dikenal, qty 0`);
    const bisa = tinggi > 0 && rumus;
    return {
      id_lem: e.id_lem,
      nama_lem: e.nama_lem,
      rumus_lem: e.rumus_lem,
      tipe: e.tipe,
      is_selected: e.is_selected,
      qty_konstanta: tinggi > 0 ? konstanta : 0,
      qty_lem: bisa ? rumus(konstanta) * 0.0001 * poQty : 0,
    };
  });

  // ── Lain-lain: qty tetap dari template ───────────────────────────────────
  const lain_lain = (template.lain_lain || []).map((e) => ({
    nama_item: e.nama_item,
    qty: e.qty,
  }));

  return {
    bom_kertas,
    bom_tinta,
    bom_corrugated,
    bom_poliban,
    bom_coating,
    bom_lem,
    lain_lain,
    peringatan,
  };
};

module.exports = { hitungBom, RUMUS_LEM, RUMUS_COATING };
