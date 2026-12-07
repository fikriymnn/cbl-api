const router = require("express").Router();
const KurangUmurSparepartLogController = require("../../controller/mtc/kurangUmurSparepartLogController");
const { auth } = require("../../middlewares/authMiddlewares");

router.get(
  "/mtc/kurangUmurSparepart/log",
  auth,
  KurangUmurSparepartLogController.getLogKurangUmur,
);

module.exports = router;
