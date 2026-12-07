const router = require("express").Router();
const {
  getMasalahSparepart,
  getMasalahSparepartById,
  createMasalahSparepart,
  getMasalahSparepartByTicket,
  getHistoriPergantianSparepart,
} = require("../../controller/mtc/sparepartProblem");
const { auth } = require("../../middlewares/authMiddlewares");

router.get(
  "/mtc/sparepart/historiPergantian",
  auth,
  getHistoriPergantianSparepart,
);
router.get("/masalahSparepart", getMasalahSparepart);
router.get("/masalahSparepart/:id", getMasalahSparepartById);
router.get("/masalahSparepartByTicket/:id", getMasalahSparepartByTicket);
//router.post("/masalahSparepart", createMasalahSparepart);
// router.put("/stokSparepart/:id", updateStokSparepart);
// router.delete("/stokSparepart/:id", deleteStokSparepart )
// router.put("/addStokSparepart/:id", addStokSparepart);

module.exports = router;
