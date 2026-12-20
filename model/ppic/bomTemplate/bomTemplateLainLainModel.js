const { Sequelize } = require("sequelize");
const db = require("../../../config/database");
const BomTemplate = require("./bomTemplateModel");

const { DataTypes } = Sequelize;

const BomTemplateLainLain = db.define(
  "bom_template_lain_lain",
  {
    id_bom_template: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: BomTemplate, key: "id" },
    },
    nama_item: { type: DataTypes.STRING, allowNull: true },
    // qty tetap, disalin apa adanya ke BOM
    qty: { type: DataTypes.FLOAT, allowNull: true },
  },
  { freezeTableName: true },
);

BomTemplate.hasMany(BomTemplateLainLain, { foreignKey: "id_bom_template", as: "lain_lain" });
BomTemplateLainLain.belongsTo(BomTemplate, { foreignKey: "id_bom_template", as: "bom_template" });

module.exports = BomTemplateLainLain;
