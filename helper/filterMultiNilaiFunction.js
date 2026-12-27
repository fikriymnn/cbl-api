const { Op } = require("sequelize");

// filter query yang bisa berisi satu nilai, beberapa nilai dipisah koma
// ("history,request finance"), atau array. Hasil null = tidak difilter
const filterMultiNilai = (value) => {
  const list = (Array.isArray(value) ? value : String(value ?? "").split(","))
    .map((v) => String(v).trim())
    .filter(Boolean);

  if (list.length === 0) return null;
  return list.length === 1 ? list[0] : { [Op.in]: list };
};

module.exports = { filterMultiNilai };
