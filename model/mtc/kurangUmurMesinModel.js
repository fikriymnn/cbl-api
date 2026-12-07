const { Sequelize } = require("sequelize");
const db = require("../../config/database");
const MasterMesin = require("../masterData/masterMesinModel");

const { DataTypes } = Sequelize;

const KurangUmur = db.define(
  "kurang_umur_mesin",
  {
    id_mesin: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: MasterMesin,
        key: "id",
      },
    },
    jumlah_dikurangi: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    // sumber pengurangan dari finish LKH (null untuk data lama)
    id_jo: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    no_jo: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    id_produksi_lkh: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    id_produksi_lkh_proses: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    id_mesin_tahapan: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    baik: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    rusak_sebagian: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    rusak_total: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
  },
  {
    freezeTableName: true,
  }
);

MasterMesin.hasMany(KurangUmur, { foreignKey: "id_mesin" });

KurangUmur.belongsTo(MasterMesin, { foreignKey: "id_mesin", as: "mesin" });

module.exports = KurangUmur;
