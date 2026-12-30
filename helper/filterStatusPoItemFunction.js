const { Op, literal } = require("sequelize");
const db = require("../config/database");

// status_po header PO tidak ikut "done" saat barang datang (hanya saat PO di-close),
// yang berubah per barang adalah status_po item. Satu PO bisa punya item progress dan
// item done sekaligus, jadi list outstanding / riwayat dicari dari status item.
// Header tetap dicek supaya PO yang cancel / sedang diajukan cancel tidak ikut diproses.
const STATUS_HEADER_PER_STATUS_ITEM = {
  progress: ["progress"],
  done: ["progress", "done", "request cancel"],
};

// hasil: potongan where untuk tabel header PO.
// status selain progress / done (request cancel, cancel) hanya ada di header
const filterPoByStatusItem = ({ status_po, tabelItem, foreignKey }) => {
  const statusHeader = STATUS_HEADER_PER_STATUS_ITEM[status_po];
  if (!statusHeader) return { status_po };

  return {
    status_po: { [Op.in]: statusHeader },
    id: {
      [Op.in]: literal(
        `(SELECT \`${foreignKey}\` FROM \`${tabelItem}\` WHERE \`is_active\` = 1 AND \`status_po\` = ${db.escape(status_po)} AND \`${foreignKey}\` IS NOT NULL)`,
      ),
    },
  };
};

module.exports = { filterPoByStatusItem };
