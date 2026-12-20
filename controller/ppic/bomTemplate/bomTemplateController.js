const { BomTemplateService } = require("./service/bomTemplateService");

// isi template dari body: bom_kertas, bom_tinta (+tinta_detail), bom_corrugated,
// bom_poliban, bom_coating, bom_lem, lain_lain
const ambilIsi = (body) => ({
  bom_kertas: body.bom_kertas,
  bom_tinta: body.bom_tinta,
  bom_corrugated: body.bom_corrugated,
  bom_poliban: body.bom_poliban,
  bom_coating: body.bom_coating,
  bom_lem: body.bom_lem,
  lain_lain: body.lain_lain,
});

const kirimError = (res, error) =>
  res.status(error.status || 500).json({ msg: error.message });

const BomTemplateController = {
  getIncoming: async (req, res) => {
    try {
      return res.status(200).json(await BomTemplateService.getIncoming(req.query));
    } catch (error) {
      return kirimError(res, error);
    }
  },

  getTemplate: async (req, res) => {
    try {
      const hasil = await BomTemplateService.getTemplate({
        ...req.query,
        id: req.params.id,
      });
      return res.status(200).json(hasil);
    } catch (error) {
      return kirimError(res, error);
    }
  },

  createTemplate: async (req, res) => {
    const { id_io_mounting } = req.body;
    if (!id_io_mounting)
      return res.status(400).json({ msg: "id_io_mounting wajib diisi" });
    try {
      const data = await BomTemplateService.createTemplate({
        isi: ambilIsi(req.body),
        id_io_mounting,
        id_user: req.user.id,
      });
      return res.status(200).json({ msg: "Template BOM berhasil dibuat", data });
    } catch (error) {
      return kirimError(res, error);
    }
  },

  updateTemplate: async (req, res) => {
    try {
      const { template, versi_baru } = await BomTemplateService.updateTemplate({
        id: req.params.id,
        isi: ambilIsi(req.body),
        id_user: req.user.id,
      });
      return res.status(200).json({
        msg: versi_baru
          ? `Template versi ${template.versi} dibuat, versi lama tetap berlaku sampai versi baru di-approve`
          : "Template BOM berhasil diupdate",
        versi_baru,
        data: template,
      });
    } catch (error) {
      return kirimError(res, error);
    }
  },

  deleteTemplate: async (req, res) => {
    try {
      await BomTemplateService.deleteTemplate({ id: req.params.id, id_user: req.user.id });
      return res.status(200).json({ msg: "Template BOM berhasil dihapus" });
    } catch (error) {
      return kirimError(res, error);
    }
  },

  requestTemplate: async (req, res) => {
    try {
      await BomTemplateService.requestTemplate({ id: req.params.id, id_user: req.user.id });
      return res.status(200).json({ msg: "Template BOM berhasil di-request" });
    } catch (error) {
      return kirimError(res, error);
    }
  },

  approveTemplate: async (req, res) => {
    try {
      await BomTemplateService.approveTemplate({ id: req.params.id, id_user: req.user.id });
      return res.status(200).json({ msg: "Template BOM berhasil di-approve" });
    } catch (error) {
      return kirimError(res, error);
    }
  },

  rejectTemplate: async (req, res) => {
    try {
      await BomTemplateService.rejectTemplate({
        id: req.params.id,
        id_user: req.user.id,
        note_reject: req.body.note_reject,
      });
      return res.status(200).json({ msg: "Template BOM berhasil di-reject" });
    } catch (error) {
      return kirimError(res, error);
    }
  },

  sudahDicek: async (req, res) => {
    try {
      await BomTemplateService.sudahDicek({
        id: req.params.id,
        id_user: req.user.id,
        note: req.body.note,
      });
      return res.status(200).json({ msg: "Tanda perlu dicek dihapus" });
    } catch (error) {
      return kirimError(res, error);
    }
  },
};

module.exports = BomTemplateController;
