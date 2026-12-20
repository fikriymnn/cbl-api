const { Sequelize } = require("sequelize");
const db = require("../../../config/database");
const BomTemplate = require("./bomTemplateModel");

const { DataTypes } = Sequelize;

const BomTemplateCoating = db.define(
  "bom_template_coating",
  {
    id_bom_template: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: BomTemplate, key: "id" },
    },
    id_coating: { type: DataTypes.INTEGER, allowNull: true },
    id_brand: { type: DataTypes.INTEGER, allowNull: true },
    nama_coating: { type: DataTypes.STRING, allowNull: true },
    nama_brand: { type: DataTypes.STRING, allowNull: true },
    tipe_coating: { type: DataTypes.STRING, allowNull: true },
    // UV_WB | VARNISH_DOFF
    rumus_coating: { type: DataTypes.STRING, allowNull: true },
    tipe: { type: DataTypes.STRING, allowNull: true },
    is_selected: { type: DataTypes.BOOLEAN, allowNull: true },
  },
  { freezeTableName: true },
);

BomTemplate.hasMany(BomTemplateCoating, { foreignKey: "id_bom_template", as: "bom_coating" });
BomTemplateCoating.belongsTo(BomTemplate, { foreignKey: "id_bom_template", as: "bom_template" });

module.exports = BomTemplateCoating;
