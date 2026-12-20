const { Sequelize } = require("sequelize");
const db = require("../../../config/database");
const BomTemplate = require("./bomTemplateModel");

const { DataTypes } = Sequelize;

const BomTemplateLem = db.define(
  "bom_template_lem",
  {
    id_bom_template: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: BomTemplate, key: "id" },
    },
    id_lem: { type: DataTypes.INTEGER, allowNull: true },
    nama_lem: { type: DataTypes.STRING, allowNull: true },
    // LOCK_BOTTOM | LEM_SAMPING | FOUR_CORNER | SAMPING_LOCK_BOTTOM | SIX_CORNER | UJUNG_LOCK_BOTTOM
    rumus_lem: { type: DataTypes.STRING, allowNull: true },
    tipe: { type: DataTypes.STRING, allowNull: true },
    is_selected: { type: DataTypes.BOOLEAN, allowNull: true },
  },
  { freezeTableName: true },
);

BomTemplate.hasMany(BomTemplateLem, { foreignKey: "id_bom_template", as: "bom_lem" });
BomTemplateLem.belongsTo(BomTemplate, { foreignKey: "id_bom_template", as: "bom_template" });

module.exports = BomTemplateLem;
