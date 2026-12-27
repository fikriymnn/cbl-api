const { Op, literal } = require("sequelize");
const db = require("../../../../config/database");
const BomTemplate = require("../../../../model/ppic/bomTemplate/bomTemplateModel");
const BomTemplateKertas = require("../../../../model/ppic/bomTemplate/bomTemplateKertasModel");
const BomTemplateTinta = require("../../../../model/ppic/bomTemplate/bomTemplateTintaModel");
const BomTemplateTintaDetail = require("../../../../model/ppic/bomTemplate/bomTemplateTintaDetailModel");
const BomTemplateCorrugated = require("../../../../model/ppic/bomTemplate/bomTemplateCorrugatedModel");
const BomTemplatePoliban = require("../../../../model/ppic/bomTemplate/bomTemplatePolibanModel");
const BomTemplateCoating = require("../../../../model/ppic/bomTemplate/bomTemplateCoatingModel");
const BomTemplateLem = require("../../../../model/ppic/bomTemplate/bomTemplateLemModel");
const BomTemplateLainLain = require("../../../../model/ppic/bomTemplate/bomTemplateLainLainModel");
const BomTemplateUserAction = require("../../../../model/ppic/bomTemplate/bomTemplateUserActionModel");
const IoMountingModel = require("../../../../model/marketing/io/ioMountingModel");
const IoModel = require("../../../../model/marketing/io/ioModel");
const Users = require("../../../../model/userModel");
const {
  galat,
  includeIsiTemplate,
  urutIsiTemplate,
} = require("../../bom/service/bomOtomatisService");
const { RUMUS_LEM, RUMUS_COATING } = require("../../bom/service/bomKalkulasiService");
const { bulatKeAtas2Desimal } = require("../../../../helper/pembulatanFunction");

const STATUS_TERBUKA = ["draft", "requested", "rejected"];
const userAttr = ["id", "nama"];

// ── Isi template ───────────────────────────────────────────────────────────
// Hanya field susunan item yang disimpan; qty tidak (dihitung saat dipakai).
const pilih = (obj, kolom) =>
  Object.fromEntries(kolom.map((k) => [k, obj?.[k] ?? null]));

const KOLOM = {
  bom_kertas: ["id_kertas", "nama_kertas", "tipe", "is_selected"],
  bom_tinta: [
    "warna_tinta",
    "id_jenis_tinta",
    "id_jenis_kertas",
    "id_jenis_warna_tinta",
    "jenis_mesin_cetak",
    "area_cetak",
  ],
  tinta_detail: ["id_item_tinta", "nama_item_tinta", "persentase_tinta"],
  bom_corrugated: ["id_corrugated", "nama_corrugated", "isi_per_pack", "tipe", "is_selected"],
  bom_poliban: [
    "id_item_poliban",
    "nama_item_poliban",
    "item_poliban",
    "isi_satu_ikat",
    "lembar_poliban",
    "tipe",
    "is_selected",
  ],
  bom_coating: [
    "id_coating",
    "id_brand",
    "nama_coating",
    "nama_brand",
    "tipe_coating",
    "rumus_coating",
    "tipe",
    "is_selected",
  ],
  bom_lem: ["id_lem", "nama_lem", "rumus_lem", "tipe", "is_selected"],
  lain_lain: ["nama_item", "qty"],
};

const MODEL_ISI = {
  bom_kertas: BomTemplateKertas,
  bom_corrugated: BomTemplateCorrugated,
  bom_poliban: BomTemplatePoliban,
  bom_coating: BomTemplateCoating,
  bom_lem: BomTemplateLem,
  lain_lain: BomTemplateLainLain,
};

const arr = (v) => (Array.isArray(v) ? v : []);

// persentase tinta disimpan maksimal 2 angka di belakang koma, dibulatkan ke atas
const persentaseTinta = (d) =>
  kosong(d?.persentase_tinta) ? null : bulatKeAtas2Desimal(d.persentase_tinta);

const validasiIsi = (isi) => {
  // rumus kosong diterima saat simpan draft (item NON COATING / NON LEM, atau
  // isi yang disalin dari BOM lama dengan rumus coating versi sebelumnya).
  // Untuk request, rumus wajib lengkap: lihat cekRumusLengkap.
  for (const c of arr(isi.bom_coating))
    if (!kosong(c.rumus_coating) && ![...RUMUS_COATING, "NON_COATING"].includes(c.rumus_coating))
      throw galat(
        400,
        `rumus_coating "${c.rumus_coating}" tidak valid (${RUMUS_COATING.join(", ")}, NON_COATING atau kosong)`,
      );
  for (const l of arr(isi.bom_lem))
    if (!kosong(l.rumus_lem) && !RUMUS_LEM[l.rumus_lem])
      throw galat(
        400,
        `rumus_lem "${l.rumus_lem}" tidak valid (${Object.keys(RUMUS_LEM).join(", ")} atau kosong)`,
      );
  for (const t of arr(isi.bom_tinta)) {
    // total dibulatkan juga, penjumlahan float bisa jadi 100.00000000000001
    const total = Number(
      arr(t.tinta_detail)
        .reduce((s, d) => s + (persentaseTinta(d) || 0), 0)
        .toFixed(2),
    );
    if (total > 100)
      throw galat(
        400,
        `Total persentase tinta ${t.warna_tinta ?? ""} ${total}%, tidak boleh lebih dari 100%`,
      );
  }
};

const kosong = (v) => v === null || v === undefined || v === "";
const isNon = (nama, jenis) => String(nama || "").toUpperCase().includes(`NON ${jenis}`);

// Template yang di-request harus memakai rumus sekarang: coating / lem selain
// item NON wajib punya rumus, supaya BOM otomatis tidak keluar dengan qty 0.
const cekRumusLengkap = async (idTemplate, transaction) => {
  const [coating, lem] = await Promise.all([
    BomTemplateCoating.findAll({ where: { id_bom_template: idTemplate }, transaction }),
    BomTemplateLem.findAll({ where: { id_bom_template: idTemplate }, transaction }),
  ]);
  const kurang = [
    ...coating
      .filter(
        (c) =>
          kosong(c.rumus_coating) &&
          !isNon(c.nama_coating, "COATING"),
      )
      .map((c) => `coating ${c.nama_coating ?? ""}`),
    ...lem
      .filter((l) => kosong(l.rumus_lem) && !isNon(l.nama_lem, "LEM"))
      .map((l) => `lem ${l.nama_lem ?? ""}`),
  ];
  if (kurang.length)
    throw galat(
      400,
      `Rumus belum dipilih untuk: ${kurang.join(", ")}. Lengkapi rumus sebelum request`,
    );
};

const simpanIsiTemplate = async (idTemplate, isi, transaction) => {
  const opt = { transaction };
  for (const [bagian, model] of Object.entries(MODEL_ISI)) {
    const rows = arr(isi[bagian]).map((e) => ({
      ...pilih(e, KOLOM[bagian]),
      id_bom_template: idTemplate,
    }));
    if (rows.length) await model.bulkCreate(rows, opt);
  }
  for (const t of arr(isi.bom_tinta)) {
    const baris = await BomTemplateTinta.create(
      { ...pilih(t, KOLOM.bom_tinta), id_bom_template: idTemplate },
      opt,
    );
    const detail = arr(t.tinta_detail).map((d) => ({
      ...pilih(d, KOLOM.tinta_detail),
      persentase_tinta: persentaseTinta(d),
      id_bom_template_tinta: baris.id,
    }));
    if (detail.length) await BomTemplateTintaDetail.bulkCreate(detail, opt);
  }
};

const hapusIsiTemplate = async (idTemplate, transaction) => {
  const tinta = await BomTemplateTinta.findAll({
    where: { id_bom_template: idTemplate },
    attributes: ["id"],
    transaction,
  });
  if (tinta.length)
    await BomTemplateTintaDetail.destroy({
      where: { id_bom_template_tinta: tinta.map((t) => t.id) },
      transaction,
    });
  for (const model of [BomTemplateTinta, ...Object.values(MODEL_ISI)])
    await model.destroy({ where: { id_bom_template: idTemplate }, transaction });
};

const catat = (idTemplate, idUser, status, note, transaction) =>
  BomTemplateUserAction.create(
    { id_bom_template: idTemplate, id_user: idUser, status, note: note ?? null },
    { transaction },
  );

// jalankan fn dalam transaksi baru
const dalamTransaksi = async (fn) => {
  const t = await db.transaction();
  try {
    const hasil = await fn(t);
    await t.commit();
    return hasil;
  } catch (err) {
    await t.rollback();
    throw err;
  }
};

const cariTemplate = async (id, transaction) => {
  const template = await BomTemplate.findOne({
    where: { id, is_active: true },
    transaction,
    lock: transaction ? transaction.LOCK.UPDATE : undefined,
  });
  if (!template) throw galat(404, "Template BOM tidak ditemukan");
  return template;
};

const pastikanStatus = (template, boleh, aksi) => {
  if (!boleh.includes(template.status))
    throw galat(
      400,
      `Template berstatus ${template.status}, tidak bisa ${aksi} (harus ${boleh.join(" / ")})`,
    );
};

// ── Service ─────────────────────────────────────────────────────────────────
const BomTemplateService = {
  // IO mounting aktif yang belum punya template approved.
  // template_terakhir: versi terakhir mounting tsb (draft / requested /
  // rejected) atau null jika belum pernah dibuat.
  getIncoming: async ({ page, limit, search, id_io }) => {
    const where = {
      is_active: true,
      id: {
        [Op.notIn]: literal(
          `(SELECT id_io_mounting FROM bom_template WHERE status = 'approved' AND is_active = 1)`,
        ),
      },
    };
    if (id_io) where.id_io = id_io;
    const whereIo = { is_active: true };
    if (search)
      where[Op.or] = [
        { nama_mounting: { [Op.like]: `%${search}%` } },
        { "$io.no_io$": { [Op.like]: `%${search}%` } },
        { "$io.customer$": { [Op.like]: `%${search}%` } },
        { "$io.produk$": { [Op.like]: `%${search}%` } },
      ];

    const query = {
      where,
      attributes: [
        "id",
        "id_io",
        "nama_mounting",
        "id_kertas",
        "nama_kertas",
        "ukuran_cetak_panjang_1",
        "ukuran_cetak_lebar_1",
        "ukuran_cetak_bagian_1",
        "ukuran_cetak_isi_1",
        "ukuran_jadi_tinggi",
        "createdAt",
      ],
      include: [
        {
          model: IoModel,
          as: "io",
          where: whereIo,
          required: true,
          attributes: ["id", "no_io", "customer", "produk"],
        },
      ],
      order: [["createdAt", "DESC"]],
    };

    const pakaiHalaman = page && limit;
    if (pakaiHalaman) {
      query.limit = parseInt(limit);
      query.offset = (parseInt(page) - 1) * parseInt(limit);
      query.subQuery = false;
    }
    const { rows, count } = await IoMountingModel.findAndCountAll({
      ...query,
      distinct: true,
    });

    const ids = rows.map((r) => r.id);
    const template = ids.length
      ? await BomTemplate.findAll({
          where: { id_io_mounting: ids, is_active: true },
          attributes: ["id", "id_io_mounting", "versi", "status", "note_reject"],
          order: [["versi", "DESC"]],
        })
      : [];
    const terakhir = new Map();
    for (const t of template)
      if (!terakhir.has(t.id_io_mounting)) terakhir.set(t.id_io_mounting, t);

    const data = rows.map((r) => ({
      ...r.toJSON(),
      template_terakhir: terakhir.get(r.id) ?? null,
    }));
    return pakaiHalaman
      ? { data, total_data: count, total_page: Math.ceil(count / parseInt(limit)) }
      : { data, total_data: count };
  },

  getTemplate: async ({
    id,
    page,
    limit,
    status,
    id_io_mounting,
    id_io,
    perlu_dicek,
    search,
  }) => {
    if (id) {
      const data = await BomTemplate.findOne({
        where: { id, is_active: true },
        include: [
          ...includeIsiTemplate,
          {
            model: IoMountingModel,
            as: "io_mounting",
            attributes: [
              "id",
              "nama_mounting",
              "id_kertas",
              "nama_kertas",
              "ukuran_cetak_panjang_1",
              "ukuran_cetak_lebar_1",
              "ukuran_cetak_bagian_1",
              "ukuran_cetak_isi_1",
              "ukuran_jadi_tinggi",
            ],
          },
          { model: Users, as: "user_create", attributes: userAttr },
          { model: Users, as: "user_approve", attributes: userAttr },
          {
            model: BomTemplateUserAction,
            as: "user_action",
            include: [{ model: Users, as: "user", attributes: userAttr }],
          },
        ],
        order: [
          ...urutIsiTemplate,
          [{ model: BomTemplateUserAction, as: "user_action" }, "createdAt", "ASC"],
        ],
      });
      if (!data) throw galat(404, "Template BOM tidak ditemukan");
      return { data };
    }

    const where = { is_active: true };
    if (status) where.status = status;
    if (id_io_mounting) where.id_io_mounting = id_io_mounting;
    if (id_io) where.id_io = id_io;
    if (perlu_dicek === "true") where.perlu_dicek = true;
    if (search)
      where[Op.or] = ["no_io", "nama_mounting", "customer", "produk"].map((k) => ({
        [k]: { [Op.like]: `%${search}%` },
      }));
    const query = {
      where,
      include: [
        { model: Users, as: "user_create", attributes: userAttr },
        { model: Users, as: "user_approve", attributes: userAttr },
      ],
      order: [["updatedAt", "DESC"]],
    };
    if (page && limit) {
      const { rows, count } = await BomTemplate.findAndCountAll({
        ...query,
        limit: parseInt(limit),
        offset: (parseInt(page) - 1) * parseInt(limit),
        distinct: true,
      });
      return {
        data: rows,
        total_data: count,
        total_page: Math.ceil(count / parseInt(limit)),
      };
    }
    return { data: await BomTemplate.findAll(query) };
  },

  createTemplate: ({ isi, id_io_mounting, id_user }) =>
    dalamTransaksi(async (t) => {
      validasiIsi(isi);
      const mounting = await IoMountingModel.findByPk(id_io_mounting, {
        include: [{ model: IoModel, as: "io" }],
        transaction: t,
      });
      if (!mounting || mounting.is_active === false)
        throw galat(404, "IO mounting tidak ditemukan");

      const terbuka = await BomTemplate.findOne({
        where: { id_io_mounting, is_active: true, status: STATUS_TERBUKA },
        transaction: t,
      });
      if (terbuka)
        throw galat(
          400,
          `Mounting ini sudah punya template versi ${terbuka.versi} berstatus ${terbuka.status}, edit template tersebut`,
        );

      const versiMaks = await BomTemplate.max("versi", {
        where: { id_io_mounting },
        transaction: t,
      });
      const template = await BomTemplate.create(
        {
          id_io_mounting,
          id_io: mounting.id_io,
          no_io: mounting.io?.no_io,
          nama_mounting: mounting.nama_mounting,
          customer: mounting.io?.customer,
          produk: mounting.io?.produk,
          versi: (versiMaks || 0) + 1,
          status: "draft",
          id_create: id_user,
        },
        { transaction: t },
      );
      await simpanIsiTemplate(template.id, isi, t);
      await catat(template.id, id_user, "create", null, t);
      return template;
    }),

  // draft / rejected: isi diganti, status kembali draft.
  // approved: dibuat versi baru (draft); versi lama tetap berlaku sampai
  //           versi baru di-approve.
  updateTemplate: ({ id, isi, id_user }) =>
    dalamTransaksi(async (t) => {
      validasiIsi(isi);
      const template = await cariTemplate(id, t);

      if (["draft", "rejected"].includes(template.status)) {
        await hapusIsiTemplate(template.id, t);
        await simpanIsiTemplate(template.id, isi, t);
        await template.update({ status: "draft" }, { transaction: t });
        await catat(template.id, id_user, "update", null, t);
        return { template, versi_baru: false };
      }

      if (template.status === "approved") {
        const terbuka = await BomTemplate.findOne({
          where: {
            id_io_mounting: template.id_io_mounting,
            is_active: true,
            status: STATUS_TERBUKA,
          },
          transaction: t,
        });
        if (terbuka)
          throw galat(
            400,
            `Sudah ada versi ${terbuka.versi} berstatus ${terbuka.status}, edit versi tersebut`,
          );
        const versiMaks = await BomTemplate.max("versi", {
          where: { id_io_mounting: template.id_io_mounting },
          transaction: t,
        });
        const baru = await BomTemplate.create(
          {
            id_io_mounting: template.id_io_mounting,
            id_io: template.id_io,
            no_io: template.no_io,
            nama_mounting: template.nama_mounting,
            customer: template.customer,
            produk: template.produk,
            versi: (versiMaks || 0) + 1,
            status: "draft",
            id_create: id_user,
          },
          { transaction: t },
        );
        await simpanIsiTemplate(baru.id, isi, t);
        await catat(baru.id, id_user, "versi baru", `dari versi ${template.versi}`, t);
        return { template: baru, versi_baru: true };
      }

      throw galat(
        400,
        template.status === "requested"
          ? "Template sedang menunggu approval, tidak bisa diedit"
          : `Template berstatus ${template.status}, tidak bisa diedit`,
      );
    }),

  // hapus draft / rejected yang belum pernah dipakai
  deleteTemplate: ({ id, id_user }) =>
    dalamTransaksi(async (t) => {
      const template = await cariTemplate(id, t);
      pastikanStatus(template, ["draft", "rejected"], "dihapus");
      await template.update({ is_active: false }, { transaction: t });
      await catat(template.id, id_user, "hapus", null, t);
    }),

  requestTemplate: ({ id, id_user }) =>
    dalamTransaksi(async (t) => {
      const template = await cariTemplate(id, t);
      pastikanStatus(template, ["draft", "rejected"], "di-request");
      await cekRumusLengkap(template.id, t);
      await template.update({ status: "requested" }, { transaction: t });
      await catat(template.id, id_user, "request", null, t);
    }),

  // approve kabag: versi ini jadi yang berlaku, versi approved sebelumnya
  // menjadi "diganti". BOM yang sudah dibuat tetap memakai versi lamanya.
  approveTemplate: ({ id, id_user }) =>
    dalamTransaksi(async (t) => {
      const template = await cariTemplate(id, t);
      pastikanStatus(template, ["requested"], "di-approve");
      const lama = await BomTemplate.findAll({
        where: {
          id_io_mounting: template.id_io_mounting,
          status: "approved",
          is_active: true,
          id: { [Op.ne]: template.id },
        },
        transaction: t,
      });
      for (const l of lama) {
        await l.update({ status: "diganti" }, { transaction: t });
        await catat(l.id, id_user, "diganti", `oleh versi ${template.versi}`, t);
      }
      await template.update(
        {
          status: "approved",
          id_approve: id_user,
          tgl_approve: new Date(),
          note_reject: null,
          perlu_dicek: false,
          alasan_perlu_dicek: null,
        },
        { transaction: t },
      );
      await catat(template.id, id_user, "approve", null, t);
    }),

  rejectTemplate: ({ id, id_user, note_reject }) =>
    dalamTransaksi(async (t) => {
      const template = await cariTemplate(id, t);
      pastikanStatus(template, ["requested"], "di-reject");
      await template.update(
        { status: "rejected", note_reject: note_reject ?? null },
        { transaction: t },
      );
      await catat(template.id, id_user, "reject", note_reject, t);
    }),

  // menghapus tanda perlu dicek setelah template dicek dan masih sesuai
  sudahDicek: ({ id, id_user, note }) =>
    dalamTransaksi(async (t) => {
      const template = await cariTemplate(id, t);
      if (!template.perlu_dicek)
        throw galat(400, "Template tidak sedang ditandai perlu dicek");
      await template.update(
        { perlu_dicek: false, alasan_perlu_dicek: null },
        { transaction: t },
      );
      await catat(template.id, id_user, "sudah dicek", note, t);
    }),
};

// ── Tanda perlu dicek dari perubahan IO mounting ───────────────────────────
// Field mounting yang menentukan isi template. Ukuran tidak termasuk karena
// selalu dibaca langsung dari mounting saat menghitung.
const FIELD_PENGARUH = {
  id_kertas: "kertas",
  id_coating_depan: "coating depan",
  id_coating_belakang: "coating belakang",
  id_lem: "lem",
  jumlah_warna: "jumlah warna",
  warna_depan: "warna depan",
  warna_belakang: "warna belakang",
};

const sama = (a, b) => String(a ?? "") === String(b ?? "");

// mountingLama: baris io_mounting sebelum diubah (bisa banyak)
// dataBaru: object yang dipakai untuk IoMounting.update
const tandaiTemplatePerluDicek = async ({
  mountingLama,
  dataBaru,
  id_user,
  transaction,
}) => {
  for (const m of mountingLama) {
    const berubah = Object.entries(FIELD_PENGARUH)
      .filter(([k]) => dataBaru[k] !== undefined && !sama(m[k], dataBaru[k]))
      .map(([, label]) => label);
    if (!berubah.length) continue;

    const template = await BomTemplate.findOne({
      where: { id_io_mounting: m.id, status: "approved", is_active: true },
      transaction,
    });
    if (!template) continue;
    const alasan = `IO mounting diubah: ${berubah.join(", ")}`;
    await template.update(
      { perlu_dicek: true, alasan_perlu_dicek: alasan },
      { transaction },
    );
    await catat(template.id, id_user, "perlu dicek", alasan, transaction);
  }
};

module.exports = { BomTemplateService, tandaiTemplatePerluDicek };
