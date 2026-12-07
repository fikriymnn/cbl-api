const { Sequelize } = require("sequelize");
const db = require("../../../config/database");
const MasterMesinMtc = require("../masterMesinModel");

const { DataTypes } = Sequelize;

const MasterMesin = db.define(
  "ms_mesin_tahapan",
  {
    kode_mesin: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    nama_mesin: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    // mesin maintenance (ms_mesin) yang umur sparepart-nya dikurangi dari hasil LKH.
    // null = tidak mengurangi umur sparepart mana pun
    id_mesin_mtc: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: MasterMesinMtc,
        key: "id",
      },
    },
    type_kapasitas: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    // true = mesin boleh dipakai beberapa JO di jam yang sama (tidak dicek bentrok)
    allow_concurrent: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: true,
      defaultValue: true,
    },
  },
  {
    freezeTableName: true,
  }
);

MasterMesin.belongsTo(MasterMesinMtc, {
  foreignKey: "id_mesin_mtc",
  as: "mesin_mtc",
});

module.exports = MasterMesin;
