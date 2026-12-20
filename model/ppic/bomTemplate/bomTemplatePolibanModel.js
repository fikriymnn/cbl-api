const { Sequelize } = require("sequelize");
const db = require("../../../config/database");
const BomTemplate = require("./bomTemplateModel");

const { DataTypes } = Sequelize;

const BomTemplatePoliban = db.define(
  "bom_template_poliban",
  {
    id_bom_template: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: BomTemplate, key: "id" },
    },
    id_item_poliban: { type: DataTypes.INTEGER, allowNull: true },
    nama_item_poliban: { type: DataTypes.STRING, allowNull: true },
    item_poliban: { type: DataTypes.STRING, allowNull: true },
    isi_satu_ikat: { type: DataTypes.FLOAT, allowNull: true },
    lembar_poliban: { type: DataTypes.FLOAT, allowNull: true },
    tipe: { type: DataTypes.STRING, allowNull: true },
    is_selected: { type: DataTypes.BOOLEAN, allowNull: true },
  },
  { freezeTableName: true },
);

BomTemplate.hasMany(BomTemplatePoliban, { foreignKey: "id_bom_template", as: "bom_poliban" });
BomTemplatePoliban.belongsTo(BomTemplate, { foreignKey: "id_bom_template", as: "bom_template" });

module.exports = BomTemplatePoliban;
