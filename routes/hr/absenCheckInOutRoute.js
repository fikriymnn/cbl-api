const router = require("express").Router();
const absenController = require("../../controller/hr/absenCheckInOutController");
const { auth } = require("../../middlewares/authMiddlewares");

router.get("/hr/absensiInOut", absenController.getAbsensiCheckinOut);
router.get("/hr/absensiInOut/log", auth, absenController.getAbsensiCheckinOutLog);
// auth wajib: user yang melakukan action dicatat di checkinout_log
router.post("/hr/absensiInOut", auth, absenController.createAbsensiCheckinOut);
router.put("/hr/absensiInOut", auth, absenController.updateAbsensiCheckinOut);
router.delete("/hr/absensiInOut", auth, absenController.deleteAbsensiCheckinOut);

module.exports = router;
