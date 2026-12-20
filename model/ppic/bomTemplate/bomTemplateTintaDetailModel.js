const { Sequelize } = require("sequelize");
const db = require("../../../config/database");
const BomTemplateTinta = require("./bomTemplateTintaModel");

const { DataTypes } = Sequelize;

const BomTemplateTintaDetail = db.define(
  "bom_template_tinta_detail",
  {
    id_bom_template_tinta: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: BomTemplateTinta, key: "id" },
    },
    id_item_tinta: { type: DataTypes.INTEGER, allowNull: true },
    nama_item_tinta: { type: DataTypes.STRING, allowNull: true },
    persentase_tinta: { type: DataTypes.FLOAT, allowNull: true },
  },
  { freezeTableName: true },
);

BomTemplateTinta.hasMany(BomTemplateTintaDetail, { foreignKey: "id_bom_template_tinta", as: "tinta_detail" });
BomTemplateTintaDetail.belongsTo(BomTemplateTinta, { foreignKey: "id_bom_template_tinta", as: "tinta" });

module.exports = BomTemplateTintaDetail;
