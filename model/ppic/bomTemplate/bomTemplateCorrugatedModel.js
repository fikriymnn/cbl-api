const { Sequelize } = require("sequelize");
const db = require("../../../config/database");
const BomTemplate = require("./bomTemplateModel");

const { DataTypes } = Sequelize;

const BomTemplateCorrugated = db.define(
  "bom_template_corrugated",
  {
    id_bom_template: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: BomTemplate, key: "id" },
    },
    id_corrugated: { type: DataTypes.INTEGER, allowNull: true },
    nama_corrugated: { type: DataTypes.STRING, allowNull: true },
    isi_per_pack: { type: DataTypes.FLOAT, allowNull: true },
    tipe: { type: DataTypes.STRING, allowNull: true },
    is_selected: { type: DataTypes.BOOLEAN, allowNull: true },
  },
  { freezeTableName: true },
);

BomTemplate.hasMany(BomTemplateCorrugated, { foreignKey: "id_bom_template", as: "bom_corrugated" });
BomTemplateCorrugated.belongsTo(BomTemplate, { foreignKey: "id_bom_template", as: "bom_template" });

module.exports = BomTemplateCorrugated;
