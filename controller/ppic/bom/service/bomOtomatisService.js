const { Op, literal } = require("sequelize");
const BomModel = require("../../../../model/ppic/bom/bomModel");
const BomKertasModel = require("../../../../model/ppic/bom/bomKertasModel");
const BomTintaModel = require("../../../../model/ppic/bom/bomTintaModel");
const BomTintaDetailModel = require("../../../../model/ppic/bom/bomTintaDetailModel");
const BomCorrugatedModel = require("../../../../model/ppic/bom/bomCorrugatedModel");
const BomPolibanModel = require("../../../../model/ppic/bom/bomPolibanModel");
const BomCoatingModel = require("../../../../model/ppic/bom/bomCoatingModel");
const BomLemModel = require("../../../../model/ppic/bom/bomLemModel");
const BomLainLain = require("../../../../model/ppic/bom/bomLainLainModel");
const BomUserAction = require("../../../../model/ppic/bom/bomUserActionModel");
const BomPpicModel = require("../../../../model/ppic/bomPpic/bomPpicModel");
const BomTemplate = require("../../../../model/ppic/bomTemplate/bomTemplateModel");
const BomTemplateKertas = require("../../../../model/ppic/bomTemplate/bomTemplateKertasModel");
const BomTemplateTinta = require("../../../../model/ppic/bomTemplate/bomTemplateTintaModel");
const BomTemplateTintaDetail = require("../../../../model/ppic/bomTemplate/bomTemplateTintaDetailModel");
const BomTemplateCorrugated = require("../../../../model/ppic/bomTemplate/bomTemplateCorrugatedModel");
const BomTemplatePoliban = require("../../../../model/ppic/bomTemplate/bomTemplatePolibanModel");
const BomTemplateCoating = require("../../../../model/ppic/bomTemplate/bomTemplateCoatingModel");
const BomTemplateLem = require("../../../../model/ppic/bomTemplate/bomTemplateLemModel");
const BomTemplateLainLain = require("../../../../model/ppic/bomTemplate/bomTemplateLainLainModel");
const IoMountingModel = require("../../../../model/marketing/io/ioMountingModel");
const JobOrderMounting = require("../../../../model/ppic/jobOrder/joMountingModel");
const SoModel = require("../../../../model/marketing/so/soModel");
const MasterJenisKertas = require("../../../../model/masterData/masterJenisKertasModel");
const MasterJenisTinta = require("../../../../model/masterData/masterJenisTintaModel");
const { hitungBom } = require("./bomKalkulasiService");

// Error dengan kode HTTP, dilempar ke controller.
const galat = (status, msg) => Object.assign(new Error(msg), { status });

// isi template lengkap (dipakai juga oleh service template)
const includeIsiTemplate = [
  { model: BomTemplateKertas, as: "bom_kertas" },
  {
    model: BomTemplateTinta,
    as: "bom_tinta",
    include: [{ model: BomTemplateTintaDetail, as: "tinta_detail" }],
  },
  { model: BomTemplateCorrugated, as: "bom_corrugated" },
  { model: BomTemplatePoliban, as: "bom_poliban" },
  { model: BomTemplateCoating, as: "bom_coating" },
  { model: BomTemplateLem, as: "bom_lem" },
  { model: BomTemplateLainLain, as: "lain_lain" },
];

// urutan isi template sesuai urutan input (id), termasuk tinta_detail
const urutIsiTemplate = [
  ...["bom_kertas", "bom_tinta", "bom_corrugated", "bom_poliban", "bom_coating", "bom_lem", "lain_lain"].map(
    (as) => [{ model: includeIsiTemplate.find((i) => i.as === as).model, as }, "id", "ASC"],
  ),
  [
    { model: BomTemplateTinta, as: "bom_tinta" },
    { model: BomTemplateTintaDetail, as: "tinta_detail" },
    "id",
    "ASC",
  ],
];

// JO dengan tipe ini tidak memakai BOM (sama dengan alur lama)
const isKanban = (tipeJo) => tipeJo === "JO KANBAN";

// BOM_WAJIB_TEMPLATE=true di .env: JO ditolak jika mounting belum punya
// template approved atau qty_bom tidak dikirim. Default false (alur lama).
const wajibTemplate = () => process.env.BOM_WAJIB_TEMPLATE === "true";

const qtyValid = (qty) => {
  const n = Number(qty);
  return qty !== null && qty !== undefined && qty !== "" && Number.isFinite(n) && n > 0
    ? n
    : null;
};

// template approved (yang berlaku) untuk satu mounting, atau null
const ambilTemplateBerlaku = (idIoMounting, transaction) =>
  BomTemplate.findOne({
    where: { id_io_mounting: idIoMounting, status: "approved", is_active: true },
    include: includeIsiTemplate,
    order: [["versi", "DESC"], ...urutIsiTemplate],
    transaction,
  });

const muatBobot = async (transaction) => {
  const [kertas, tinta] = await Promise.all([
    MasterJenisKertas.findAll({ attributes: ["id", "bobot"], transaction }),
    MasterJenisTinta.findAll({ attributes: ["id", "bobot"], transaction }),
  ]);
  return {
    bobotKertas: new Map(kertas.map((k) => [k.id, parseFloat(k.bobot)])),
    bobotTinta: new Map(tinta.map((k) => [k.id, parseFloat(k.bobot)])),
  };
};

const ringkasTemplate = (template) => ({
  id: template.id,
  versi: template.versi,
  perlu_dicek: template.perlu_dicek,
  alasan_perlu_dicek: template.alasan_perlu_dicek,
});

const UKURAN_MOUNTING = [
  "ukuran_cetak_panjang_1",
  "ukuran_cetak_lebar_1",
  "ukuran_cetak_bagian_1",
  "ukuran_cetak_isi_1",
  "ukuran_jadi_tinggi",
];

// Hitung BOM untuk satu mounting dengan template yang berlaku.
// idBomTemplateDiminta: id template dari hasil preview frontend; jika sudah
// bukan template yang berlaku (ada versi baru), ditolak supaya user preview ulang.
const hitungDenganTemplateBerlaku = async ({
  id_io_mounting,
  qty,
  id_bom_template_diminta,
  transaction,
}) => {
  const qtyPcs = qtyValid(qty);
  if (!qtyPcs) throw galat(400, "qty wajib diisi dan lebih dari 0");

  const mounting = await IoMountingModel.findByPk(id_io_mounting, { transaction });
  if (!mounting || mounting.is_active === false)
    throw galat(404, "IO mounting tidak ditemukan");

  const template = await ambilTemplateBerlaku(id_io_mounting, transaction);
  if (!template)
    throw galat(
      404,
      `Mounting ${mounting.nama_mounting ?? id_io_mounting} belum punya template BOM yang approved`,
    );
  if (
    id_bom_template_diminta &&
    Number(id_bom_template_diminta) !== Number(template.id)
  )
    throw galat(
      409,
      `Template BOM mounting ${mounting.nama_mounting} sudah berganti ke versi ${template.versi}, lakukan preview ulang`,
    );

  const { bobotKertas, bobotTinta } = await muatBobot(transaction);
  const { peringatan, ...hasil } = hitungBom({
    template: template.toJSON(),
    mounting,
    qty: qtyPcs,
    bobotKertas,
    bobotTinta,
  });

  return {
    template: ringkasTemplate(template),
    mounting: {
      id: mounting.id,
      id_io: mounting.id_io,
      nama_mounting: mounting.nama_mounting,
      ...Object.fromEntries(UKURAN_MOUNTING.map((k) => [k, mounting[k]])),
    },
    qty: qtyPcs,
    hasil,
    peringatan,
  };
};

// Nomor BOM: BM-0001/MM/YY, urut per tahun (sama dengan createBomModel)
const generateNoBom = async (transaction) => {
  const now = new Date();
  const startOfYear = new Date(now.getFullYear(), 0, 1);
  const endOfYear = new Date(now.getFullYear(), 11, 31, 23, 59, 59);
  const last = await BomModel.findOne({
    where: { createdAt: { [Op.between]: [startOfYear, endOfYear] } },
    order: [
      [literal(`CAST(SUBSTRING_INDEX(SUBSTRING(no_bom, 4), '/', 1) AS UNSIGNED)`), "DESC"],
      ["createdAt", "DESC"],
    ],
    transaction,
  });
  let next = 1;
  if (last?.no_bom) {
    const seq = parseInt(last.no_bom.substring(3, last.no_bom.indexOf("/")), 10);
    if (Number.isFinite(seq)) next = seq + 1;
  }
  const bulan = String(now.getMonth() + 1).padStart(2, "0");
  const tahun = String(now.getFullYear()).slice(2);
  return `BM-${String(next).padStart(4, "0")}/${bulan}/${tahun}`;
};

const simpanIsiBom = async (idBom, hasil, transaction) => {
  const opt = { transaction };
  const denganId = (rows) => rows.map((r) => ({ ...r, id_bom: idBom }));
  if (hasil.bom_kertas.length)
    await BomKertasModel.bulkCreate(denganId(hasil.bom_kertas), opt);
  for (const { tinta_detail, ...tinta } of hasil.bom_tinta) {
    const baris = await BomTintaModel.create({ ...tinta, id_bom: idBom }, opt);
    if (tinta_detail.length)
      await BomTintaDetailModel.bulkCreate(
        tinta_detail.map((d) => ({ ...d, id_bom_tinta: baris.id })),
        opt,
      );
  }
  if (hasil.bom_corrugated.length)
    await BomCorrugatedModel.bulkCreate(denganId(hasil.bom_corrugated), opt);
  if (hasil.bom_poliban.length)
    await BomPolibanModel.bulkCreate(denganId(hasil.bom_poliban), opt);
  if (hasil.bom_coating.length)
    await BomCoatingModel.bulkCreate(denganId(hasil.bom_coating), opt);
  if (hasil.bom_lem.length) await BomLemModel.bulkCreate(denganId(hasil.bom_lem), opt);
  if (hasil.lain_lain.length) await BomLainLain.bulkCreate(denganId(hasil.lain_lain), opt);
};

const hapusIsiBom = async (idBom, transaction) => {
  const opt = { where: { id_bom: idBom }, transaction };
  const tinta = await BomTintaModel.findAll({ ...opt, attributes: ["id"] });
  if (tinta.length)
    await BomTintaDetailModel.destroy({
      where: { id_bom_tinta: tinta.map((x) => x.id) },
      transaction,
    });
  for (const model of [
    BomTintaModel,
    BomKertasModel,
    BomCorrugatedModel,
    BomPolibanModel,
    BomCoatingModel,
    BomLemModel,
    BomLainLain,
  ])
    await model.destroy(opt);
};

// BOM otomatis untuk JO baru, langsung approved.
const buatBomJo = async ({ jo, perhitungan, id_user, transaction }) => {
  const now = new Date();
  const bom = await BomModel.create(
    {
      id_jo: jo.id,
      id_io: jo.id_io,
      id_so: jo.id_so || null,
      id_io_mounting: perhitungan.mounting.id,
      nama_mounting: perhitungan.mounting.nama_mounting,
      id_bom_template: perhitungan.template.id,
      versi_template: perhitungan.template.versi,
      sumber: "jo",
      qty_pcs: perhitungan.qty,
      no_jo: jo.no_jo,
      no_bom: await generateNoBom(transaction),
      no_io: jo.no_io,
      no_so: jo.no_so,
      customer: jo.customer,
      produk: jo.produk,
      id_create_bom: id_user,
      // otomatis approve: efek sama dengan approveBom
      id_approve_bom: id_user,
      tgl_approve_bom: now,
      status: "history",
      status_proses: "done",
      is_bom_ppic_done: false,
    },
    { transaction },
  );
  await simpanIsiBom(bom.id, perhitungan.hasil, transaction);
  if (jo.id_so)
    await SoModel.update(
      { is_bom_done: true },
      { where: { id: jo.id_so }, transaction },
    );
  await BomUserAction.create(
    { id_bom: bom.id, id_user, status: "approve otomatis (JO dibuat)" },
    { transaction },
  );
  return bom;
};

// Alur lama untuk JO tanpa template: tautkan BOM / BOM PPIC IO tersebut yang
// BELUM punya JO (sebelumnya mengambil BOM sembarang, termasuk milik JO lain).
const tautkanBomLama = async ({ jo, transaction }) => {
  const kunci = jo.id_so ? { id_so: jo.id_so } : { id_io: jo.id_io };
  const urut = [["createdAt", "DESC"]];
  const bom = await BomModel.findOne({
    where: { ...kunci, id_jo: null, is_active: true },
    order: urut,
    transaction,
  });
  if (bom)
    await BomModel.update(
      { id_jo: jo.id, no_jo: jo.no_jo },
      { where: { id: bom.id }, transaction },
    );
  const bomPpic = await BomPpicModel.findOne({
    where: { ...kunci, id_jo: null, is_active: true },
    order: urut,
    transaction,
  });
  if (bomPpic)
    await BomPpicModel.update(
      { id_jo: jo.id, no_jo: jo.no_jo },
      { where: { id: bomPpic.id }, transaction },
    );
  return { id_bom: bom?.id ?? null, id_bom_ppic: bomPpic?.id ?? null };
};

// Dipanggil saat JO dibuat (createJobOrder / createJobOrderKanban).
// Hasil dikembalikan ke frontend sebagai `bom` di response JO.
const prosesBomSaatBuatJo = async ({
  jo,
  jo_mounting,
  qty_bom,
  id_bom_template,
  id_user,
  transaction,
}) => {
  if (isKanban(jo.tipe_jo))
    return { dibuat: false, alasan: "JO Kanban tidak memakai BOM" };

  const terpilih = (jo_mounting || []).find((e) => e.is_selected === true);
  const template = terpilih
    ? await ambilTemplateBerlaku(terpilih.id_io_mounting, transaction)
    : null;
  const qtyPcs = qtyValid(qty_bom);

  if (template && qtyPcs) {
    const perhitungan = await hitungDenganTemplateBerlaku({
      id_io_mounting: terpilih.id_io_mounting,
      qty: qtyPcs,
      id_bom_template_diminta: id_bom_template,
      transaction,
    });
    const bom = await buatBomJo({ jo, perhitungan, id_user, transaction });
    return {
      dibuat: true,
      id_bom: bom.id,
      no_bom: bom.no_bom,
      template: perhitungan.template,
      qty: perhitungan.qty,
      peringatan: perhitungan.peringatan,
    };
  }

  const alasan = !terpilih
    ? "Tidak ada mounting yang dipilih (is_selected)"
    : !template
      ? `Mounting ${terpilih.nama_mounting ?? terpilih.id_io_mounting} belum punya template BOM yang approved`
      : "qty_bom tidak dikirim";
  if (wajibTemplate()) throw galat(400, alasan);

  const lama = await tautkanBomLama({ jo, transaction });
  return { dibuat: false, alasan, bom_lama: lama };
};

// Dipanggil setelah JO di-update. BOM otomatis milik JO dihitung ulang dengan
// template berlaku terbaru dan mounting terpilih saat ini, selama BOM PPIC
// untuk BOM tersebut belum dibuat. qty_bom opsional: jika tidak dikirim,
// dipakai qty pcs BOM sebelumnya.
const prosesBomSaatUpdateJo = async ({
  jo,
  qty_bom,
  id_bom_template,
  id_user,
  transaction,
}) => {
  if (isKanban(jo.tipe_jo))
    return { diubah: false, alasan: "JO Kanban tidak memakai BOM" };

  const terpilih = await JobOrderMounting.findOne({
    where: { id_jo: jo.id, is_selected: true, is_active: true },
    order: [["updatedAt", "DESC"]],
    transaction,
  });
  if (!terpilih)
    return { diubah: false, alasan: "Tidak ada mounting yang dipilih (is_selected)" };

  const bomJo = await BomModel.findOne({
    where: { id_jo: jo.id, sumber: "jo", is_active: true },
    transaction,
  });
  const qtyPcs = qtyValid(qty_bom) ?? (bomJo ? qtyValid(bomJo.qty_pcs) : null);

  if (!bomJo) {
    // JO dibuat sebelum mounting punya template / tanpa qty_bom
    const bomLain = await BomModel.findOne({
      where: { id_jo: jo.id, is_active: true },
      transaction,
    });
    if (bomLain)
      return { diubah: false, alasan: `JO memakai BOM manual ${bomLain.no_bom}` };
    const template = await ambilTemplateBerlaku(terpilih.id_io_mounting, transaction);
    if (!template || !qtyPcs)
      return {
        diubah: false,
        alasan: !template
          ? "Mounting belum punya template BOM yang approved"
          : "qty_bom tidak dikirim",
      };
    const perhitungan = await hitungDenganTemplateBerlaku({
      id_io_mounting: terpilih.id_io_mounting,
      qty: qtyPcs,
      id_bom_template_diminta: id_bom_template,
      transaction,
    });
    const bom = await buatBomJo({ jo, perhitungan, id_user, transaction });
    return {
      diubah: true,
      dibuat: true,
      id_bom: bom.id,
      no_bom: bom.no_bom,
      template: perhitungan.template,
      qty: perhitungan.qty,
      peringatan: perhitungan.peringatan,
    };
  }

  const bomPpic = await BomPpicModel.findOne({
    where: { id_bom: bomJo.id, is_active: true },
    transaction,
  });
  if (bomPpic)
    return {
      diubah: false,
      id_bom: bomJo.id,
      no_bom: bomJo.no_bom,
      alasan: `BOM PPIC ${bomPpic.no_bom_ppic} sudah dibuat, BOM tidak dihitung ulang`,
    };
  if (!qtyPcs)
    return { diubah: false, id_bom: bomJo.id, alasan: "qty_bom tidak dikirim" };

  const perhitungan = await hitungDenganTemplateBerlaku({
    id_io_mounting: terpilih.id_io_mounting,
    qty: qtyPcs,
    id_bom_template_diminta: id_bom_template,
    transaction,
  });

  await BomModel.update(
    {
      id_io_mounting: perhitungan.mounting.id,
      nama_mounting: perhitungan.mounting.nama_mounting,
      id_bom_template: perhitungan.template.id,
      versi_template: perhitungan.template.versi,
      qty_pcs: perhitungan.qty,
      no_jo: jo.no_jo,
    },
    { where: { id: bomJo.id }, transaction },
  );
  await hapusIsiBom(bomJo.id, transaction);
  await simpanIsiBom(bomJo.id, perhitungan.hasil, transaction);
  await BomUserAction.create(
    {
      id_bom: bomJo.id,
      id_user,
      status: `hitung ulang (JO di-update, template v${perhitungan.template.versi})`,
    },
    { transaction },
  );
  return {
    diubah: true,
    id_bom: bomJo.id,
    no_bom: bomJo.no_bom,
    versi_sebelumnya: bomJo.versi_template,
    template: perhitungan.template,
    qty: perhitungan.qty,
    peringatan: perhitungan.peringatan,
  };
};

module.exports = {
  galat,
  includeIsiTemplate,
  urutIsiTemplate,
  ambilTemplateBerlaku,
  hitungDenganTemplateBerlaku,
  generateNoBom,
  prosesBomSaatBuatJo,
  prosesBomSaatUpdateJo,
};
