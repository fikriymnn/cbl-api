const { Sequelize } = require("sequelize");
const db = require("../../../config/database");
const IoMountingModel = require("../../marketing/io/ioMountingModel");
const BomModel = require("../bom/bomModel");
const Users = require("../../userModel");

const { DataTypes } = Sequelize;

// Template BOM per IO mounting (satu baris per versi). Isinya susunan item
// tanpa qty; qty dihitung saat preview / pembuatan JO.
// status: draft | requested | approved | rejected | diganti
// Template yang berlaku untuk satu mounting = status "approved" (maks satu).
const BomTemplate = db.define(
  "bom_template",
  {
    id_io_mounting: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: IoMountingModel, key: "id" },
    },
    id_io: { type: DataTypes.INTEGER, allowNull: true },
    no_io: { type: DataTypes.STRING, allowNull: true },
    nama_mounting: { type: DataTypes.STRING, allowNull: true },
    customer: { type: DataTypes.STRING, allowNull: true },
    produk: { type: DataTypes.STRING, allowNull: true },
    versi: { type: DataTypes.INTEGER, allowNull: false },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: "draft",
    },
    note_reject: { type: DataTypes.STRING, allowNull: true },
    perlu_dicek: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    alasan_perlu_dicek: { type: DataTypes.STRING, allowNull: true },
    id_create: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: { model: Users, key: "id" },
    },
    id_approve: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: { model: Users, key: "id" },
    },
    tgl_approve: { type: DataTypes.DATE, allowNull: true },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
  },
  { freezeTableName: true },
);

IoMountingModel.hasMany(BomTemplate, {
  foreignKey: "id_io_mounting",
  as: "bom_template",
});
BomTemplate.belongsTo(IoMountingModel, {
  foreignKey: "id_io_mounting",
  as: "io_mounting",
});

BomTemplate.hasMany(BomModel, { foreignKey: "id_bom_template", as: "bom" });
BomModel.belongsTo(BomTemplate, {
  foreignKey: "id_bom_template",
  as: "bom_template",
});

Users.hasMany(BomTemplate, { foreignKey: "id_create", as: "bom_template_create" });
BomTemplate.belongsTo(Users, { foreignKey: "id_create", as: "user_create" });
Users.hasMany(BomTemplate, {
  foreignKey: "id_approve",
  as: "bom_template_approve",
});
BomTemplate.belongsTo(Users, { foreignKey: "id_approve", as: "user_approve" });

module.exports = BomTemplate;
