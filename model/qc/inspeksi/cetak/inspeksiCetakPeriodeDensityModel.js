const { Sequelize } = require("sequelize");
const { DataTypes } = Sequelize;
const db = require("../../../../config/database");
const InspeksiCetakPeriodePoint = require("./inspeksiCetakPeriodePointModel");

// density per warna di setiap pengecekan periode cetak (opsional)
const InspeksiCetakPeriodeDensity = db.define(
  "cs_inspeksi_cetak_periode_density",
  {
    id_inspeksi_cetak_periode_point: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    color_name: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    density: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
  },
  {
    freezeTableName: true,
  },
);

InspeksiCetakPeriodePoint.hasMany(InspeksiCetakPeriodeDensity, {
  foreignKey: "id_inspeksi_cetak_periode_point",
  as: "inspeksi_cetak_periode_density",
  constraints: false,
});
InspeksiCetakPeriodeDensity.belongsTo(InspeksiCetakPeriodePoint, {
  foreignKey: "id_inspeksi_cetak_periode_point",
  as: "inspeksi_cetak_periode_point",
  constraints: false,
});

module.exports = InspeksiCetakPeriodeDensity;
