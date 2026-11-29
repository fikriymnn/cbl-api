const { Sequelize } = require("sequelize");
const db = require("../../config/database");
const KaryawanModel = require("./karyawanModel");
const UserModel = require("../userModel");

const { DataTypes } = Sequelize;

// Log add / update / delete data checkinout lewat API.
// Tabel terpisah dari checkinout (data mesin fingerprint).
const CheckInOutLog = db.define(
  "checkinout_log",
  {
    // add | update | delete
    action: {
      type: DataTypes.STRING(10),
      allowNull: false,
    },
    note: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    // karyawan pemilik data absen yang di-action
    userid: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    // nilai sebelum action (NULL untuk add)
    checktime_lama: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    checktype_lama: {
      type: DataTypes.STRING(5),
      allowNull: true,
    },
    // nilai sesudah action (NULL untuk delete)
    checktime_baru: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    checktype_baru: {
      type: DataTypes.STRING(5),
      allowNull: true,
    },
    // user yang melakukan action
    id_user: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    id_karyawan_user: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    nama_user: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    ip_address: {
      type: DataTypes.STRING(64),
      allowNull: true,
    },
    user_agent: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
  },
  {
    freezeTableName: true,
    timestamps: true,
    updatedAt: false, // log tidak pernah diubah, createdAt = waktu action
  },
);

CheckInOutLog.belongsTo(KaryawanModel, {
  foreignKey: "userid",
  targetKey: "userid",
  as: "karyawan",
  constraints: false,
});
CheckInOutLog.belongsTo(UserModel, {
  foreignKey: "id_user",
  as: "user",
  constraints: false,
});

module.exports = CheckInOutLog;
