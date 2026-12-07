const { Sequelize } = require("sequelize");
const db = require("../../../config/database");
const MasterHargaPengiriman = require("./masterHargaPengirimanModel");
const MasterMarketing = require("./masterMarketingModel");

const { DataTypes } = Sequelize;

const MasterCustomer = db.define(
  "ms_customer",
  {
    id_marketing: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: MasterMarketing,
        key: "id",
      },
    },
    id_harga_pengiriman: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: MasterHargaPengiriman,
        key: "id",
      },
    },
    nama_customer: {
      type: DataTypes.STRING,
      allowNull: true,
      defaultValue: "",
    },
    // 3 huruf kapital, unik; dipakai di nomor standar warna (CT-SLS001/CBL/1226)
    inisial_customer: {
      type: DataTypes.STRING(3),
      allowNull: true,
    },
    email: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    npwp: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    kontak_person: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    alamat_kantor: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    alamat_penagihan: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    telepon: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    no_legalitas: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    toleransi_pengiriman: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    top_faktur: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    fax: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    kode_marketing: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    saldo: {
      type: DataTypes.FLOAT,
      allowNull: true,
      defaultValue: 0,
    },
    is_customer_kanban: {
      type: DataTypes.BOOLEAN,
      allowNull: true,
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
  },
);

MasterHargaPengiriman.hasMany(MasterCustomer, {
  foreignKey: "id_harga_pengiriman",
  as: "customer",
});
MasterCustomer.belongsTo(MasterHargaPengiriman, {
  foreignKey: "id_harga_pengiriman",
  as: "harga_pengiriman",
});

MasterMarketing.hasMany(MasterCustomer, {
  foreignKey: "id_marketing",
  as: "customer",
});
MasterCustomer.belongsTo(MasterMarketing, {
  foreignKey: "id_marketing",
  as: "marketing",
});

module.exports = MasterCustomer;
