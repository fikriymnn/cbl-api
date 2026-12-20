const router = require("express").Router();
const BomTemplateController = require("../../../controller/ppic/bomTemplate/bomTemplateController");
const { auth } = require("../../../middlewares/authMiddlewares");

// /incoming harus di atas /:id?
router.get("/ppic/bomTemplate/incoming", auth, BomTemplateController.getIncoming);
router.get("/ppic/bomTemplate/:id?", auth, BomTemplateController.getTemplate);
router.post("/ppic/bomTemplate", auth, BomTemplateController.createTemplate);
router.put("/ppic/bomTemplate/request/:id", auth, BomTemplateController.requestTemplate);
router.put("/ppic/bomTemplate/approve/:id", auth, BomTemplateController.approveTemplate);
router.put("/ppic/bomTemplate/reject/:id", auth, BomTemplateController.rejectTemplate);
router.put("/ppic/bomTemplate/sudahDicek/:id", auth, BomTemplateController.sudahDicek);
router.put("/ppic/bomTemplate/:id", auth, BomTemplateController.updateTemplate);
router.delete("/ppic/bomTemplate/:id", auth, BomTemplateController.deleteTemplate);

module.exports = router;
