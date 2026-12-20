const { Sequelize } = require("sequelize");
const db = require("../../../config/database");
const BomTemplate = require("./bomTemplateModel");

const { DataTypes } = Sequelize;

const BomTemplateTinta = db.define(
  "bom_template_tinta",
  {
    id_bom_template: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: BomTemplate, key: "id" },
    },
    warna_tinta: { type: DataTypes.STRING, allowNull: true },
    id_jenis_tinta: { type: DataTypes.INTEGER, allowNull: true },
    id_jenis_kertas: { type: DataTypes.INTEGER, allowNull: true },
    id_jenis_warna_tinta: { type: DataTypes.INTEGER, allowNull: true },
    jenis_mesin_cetak: { type: DataTypes.STRING, allowNull: true },
    area_cetak: { type: DataTypes.FLOAT, allowNull: true },
  },
  { freezeTableName: true },
);

BomTemplate.hasMany(BomTemplateTinta, { foreignKey: "id_bom_template", as: "bom_tinta" });
BomTemplateTinta.belongsTo(BomTemplate, { foreignKey: "id_bom_template", as: "bom_template" });

module.exports = BomTemplateTinta;
