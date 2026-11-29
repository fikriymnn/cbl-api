const router = require("express").Router();
const { auth } = require("../../../../middlewares/authMiddlewares");
const inspeksiFinalController = require("../../../../controller/qc/inspeksi/final/inspeksiFinalController");

router.get(
  "/qc/cs/inspeksiFinal/:id?",
  auth,
  inspeksiFinalController.getInspeksiFinal
);

router.post(
  "/qc/cs/inspeksiFinal",
  inspeksiFinalController.createInspeksiFinal
);

router.get(
  "/qc/cs/inspeksiFinal/start/:id",
  auth,
  inspeksiFinalController.startInspeksiFinal
);

router.put(
  "/qc/cs/inspeksiFinal/:id",
  auth,
  inspeksiFinalController.updateInspeksiFinal
);

// approval atasan setelah QC selesai mengerjakan
router.put(
  "/qc/cs/inspeksiFinal/approve/:id",
  auth,
  inspeksiFinalController.approveInspeksiFinal
);

router.put(
  "/qc/cs/inspeksiFinal/reject/:id",
  auth,
  inspeksiFinalController.rejectInspeksiFinal
);

module.exports = router;
