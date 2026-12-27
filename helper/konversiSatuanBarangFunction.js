const MasterBarang = require("../model/masterData/barang/masterBarangModel");
const MasterUnit = require("../model/masterData/barang/masterUnitModel");

// buang sisa floating point, contoh (0.3 - 0.1) * 500 = 99.99999999999999
const bulatkanQty = (qty) => Number(Number(qty || 0).toFixed(6));

// konversi dari satuan beli (PO) ke satuan inventory (gudang) sesuai master barang:
// qty gudang = qty beli x inventory_convert, contoh 1 RIM x 500 = 500 LP
// tidak dikonversi (faktor 1, satuan tetap dari PO) kalau satuan beli / satuan
// inventory belum diisi ("Unknown Unit" di layar master barang) atau
// inventory_convert kosong / 0
const getKonversiGudang = async ({ id_item, satuan, transaction = null }) => {
  const barang = id_item
    ? await MasterBarang.findByPk(id_item, {
        include: [
          { model: MasterUnit, as: "purchase_unit" },
          { model: MasterUnit, as: "inventory_unit" },
        ],
        transaction,
      })
    : null;

  const faktor = Number(barang?.inventory_convert || 0);
  const isKonversi =
    Boolean(barang?.purchase_unit) &&
    Boolean(barang?.inventory_unit) &&
    faktor > 0;

  return {
    satuan: isKonversi ? barang.inventory_unit.nama_unit : satuan || null,
    toQtyGudang: (qty) =>
      bulatkanQty(Number(qty || 0) * (isKonversi ? faktor : 1)),
  };
};

module.exports = { getKonversiGudang, bulatkanQty };
