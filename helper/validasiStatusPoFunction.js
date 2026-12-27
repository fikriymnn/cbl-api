// approve / reject PO hanya boleh dari status yang sesuai tahapnya, supaya PO yang
// sudah diputuskan tidak bisa diproses ulang. Hasil null = status sesuai
const validasiStatusPo = ({ dataPo, statusWajib, aksi }) => {
  if (dataPo.status === statusWajib) return null;
  return {
    status_code: 400,
    success: false,
    message: `PO ${dataPo.no_purchase_order || ""} tidak bisa di ${aksi} karena statusnya "${dataPo.status || "-"}", seharusnya "${statusWajib}"`,
  };
};

module.exports = { validasiStatusPo };
