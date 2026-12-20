const { Sequelize } = require("sequelize");
const db = require("../../../config/database");
const BomTemplate = require("./bomTemplateModel");
const Users = require("../../userModel");

const { DataTypes } = Sequelize;

const BomTemplateUserAction = db.define(
  "bom_template_user_action",
  {
    id_bom_template: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: BomTemplate, key: "id" },
    },
    id_user: { type: DataTypes.INTEGER, allowNull: true },
    status: { type: DataTypes.STRING(30), allowNull: false },
    note: { type: DataTypes.STRING, allowNull: true },
  },
  { freezeTableName: true },
);

BomTemplate.hasMany(BomTemplateUserAction, { foreignKey: "id_bom_template", as: "user_action" });
BomTemplateUserAction.belongsTo(BomTemplate, { foreignKey: "id_bom_template", as: "bom_template" });
Users.hasMany(BomTemplateUserAction, { foreignKey: "id_user", as: "bom_template_user_action" });
BomTemplateUserAction.belongsTo(Users, { foreignKey: "id_user", as: "user" });

module.exports = BomTemplateUserAction;
