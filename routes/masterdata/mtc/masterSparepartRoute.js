const router = require("express").Router();
const {
  getMasterSparepart,
  getMasterSparepartById,
  createMasterSparepart,
  updateMasterSparepart,
  deleteMasterSparepart,
} = require("../../../controller/masterData/masterSparepartController");
const { auth } = require("../../../middlewares/authMiddlewares");

router.get("/master/sparepart", getMasterSparepart);
router.get("/master/sparepart/:id", getMasterSparepartById);
router.post("/master/sparepart", auth, createMasterSparepart);
router.put("/master/sparepart/:id", auth, updateMasterSparepart);
router.delete("/master/sparepart/:id", auth, deleteMasterSparepart);
// pengurangan umur sparepart sekarang otomatis dari finish LKH
// (controller/mtc/service/kurangUmurSparepartService.js)

module.exports = router;
