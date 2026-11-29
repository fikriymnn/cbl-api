const { Sequelize } = require("sequelize");
const { DataTypes } = Sequelize;
const db = require("../../../../config/database");
const Users = require("../../../userModel");
const InspeksiFinal = require("./inspeksiFinalModel");

// Histori alur inspeksi final: submit QC, approve / reject atasan, reject FG.
const InspeksiFinalHistory = db.define(
  "cs_inspeksi_final_history",
  {
    id_inspeksi_final: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    // submit | approve | reject | reject fg
    aksi: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    // bisa kirim / tidak bisa di kirim
    status_inspeksi: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    note: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    id_user: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    id_incoming_barang_jadi: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    // JSON string (header + point + sub) saat submit
    data_snapshot: {
      type: DataTypes.TEXT("long"),
      allowNull: true,
    },
  },
  {
    freezeTableName: true,
    timestamps: true,
    updatedAt: false, // histori tidak pernah diubah
  },
);

InspeksiFinal.hasMany(InspeksiFinalHistory, {
  foreignKey: "id_inspeksi_final",
  as: "history",
  constraints: false,
});
InspeksiFinalHistory.belongsTo(InspeksiFinal, {
  foreignKey: "id_inspeksi_final",
  as: "inspeksi_final",
  constraints: false,
});
InspeksiFinalHistory.belongsTo(Users, {
  foreignKey: "id_user",
  as: "user",
  constraints: false,
});

module.exports = InspeksiFinalHistory;
