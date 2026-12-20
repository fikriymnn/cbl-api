const { Sequelize } = require("sequelize");
const db = require("../../../config/database");
const BomTemplate = require("./bomTemplateModel");

const { DataTypes } = Sequelize;

const BomTemplateKertas = db.define(
  "bom_template_kertas",
  {
    id_bom_template: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: BomTemplate, key: "id" },
    },
    id_kertas: { type: DataTypes.INTEGER, allowNull: true },
    nama_kertas: { type: DataTypes.STRING, allowNull: true },
    tipe: { type: DataTypes.STRING, allowNull: true },
    is_selected: { type: DataTypes.BOOLEAN, allowNull: true },
  },
  { freezeTableName: true },
);

BomTemplate.hasMany(BomTemplateKertas, { foreignKey: "id_bom_template", as: "bom_kertas" });
BomTemplateKertas.belongsTo(BomTemplate, { foreignKey: "id_bom_template", as: "bom_template" });

module.exports = BomTemplateKertas;
