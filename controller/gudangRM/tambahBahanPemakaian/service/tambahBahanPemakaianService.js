const { Op, Sequelize } = require("sequelize");
const db = require("../../../../config/database");
const TambahBahanPemakaian = require("../../../../model/gudangRM/tambahBahanPemakaian/tambahBahanPemakaianModel");
const TambahBahanPemakaianDefect = require("../../../../model/gudangRM/tambahBahanPemakaian/tambahBahanPemakaianDefectModel");
const JobOrder = require("../../../../model/ppic/jobOrder/jobOrderModel");
const MasterBarang = require("../../../../model/masterData/barang/masterBarangModel");
const Users = require("../../../../model/userModel");
const JobOrderMounting = require("../../../../model/ppic/jobOrder/joMountingModel");

// tambahkan qty_pcs = qty_tambah_bahan_druk * (ukuran_cetak_isi_1 + ukuran_cetak_isi_2)
// dari jo mounting yang dipilih (is_selected) per id_jo
const withQtyPcs = async (records) => {
  const list = (Array.isArray(records) ? records : [records])
    .filter(Boolean)
    .map((item) => (item.toJSON ? item.toJSON() : item));

  const listIdJo = [...new Set(list.map((item) => item.id_jo).filter(Boolean))];
  const dataMounting = listIdJo.length
    ? await JobOrderMounting.findAll({
        where: { id_jo: listIdJo, is_selected: true, is_active: true },
        attributes: ["id_jo", "ukuran_cetak_isi_1", "ukuran_cetak_isi_2"],
      })
    : [];

  const isiMap = {};
  dataMounting.forEach((m) => {
    if (isiMap[m.id_jo] === undefined) {
      isiMap[m.id_jo] =
        (m.ukuran_cetak_isi_1 || 0) + (m.ukuran_cetak_isi_2 || 0);
    }
  });

  const result = list.map((item) => {
    const isi = isiMap[item.id_jo] || 0;
    const defect = item.tambah_bahan_pemakaian_defect;
    return {
      ...item,
      isi_mounting: isi,
      qty_pcs: (item.qty_tambah_bahan_druk || 0) * isi,
      ...(Array.isArray(defect) && {
        tambah_bahan_pemakaian_defect: defect.map((d) => ({
          ...d,
          qty_pcs: (d.qty_tambah_bahan_druk || 0) * isi,
        })),
      }),
    };
  });

  return Array.isArray(records) ? result : result[0] || null;
};

// filter where yang dipakai bersama oleh get & rekap
const buildWhere = ({
  start_date,
  end_date,
  status,
  status_tiket,
  search,
  id_jo,
  id_kertas,
  tgl_filter = {},
}) => {
  let obj = { is_active: true };

  if (search) {
    obj = {
      ...obj,
      [Op.or]: [
        { no_jo: { [Op.like]: `%${search}%` } },
        { nama_kertas: { [Op.like]: `%${search}%` } },
      ],
    };
  }
  if (status) obj.status = status;
  if (status_tiket) obj.status_tiket = status_tiket;
  if (id_jo) obj.id_jo = id_jo;
  if (id_kertas) obj.id_kertas = id_kertas;

  if (start_date && end_date) {
    const startDate = new Date(start_date).setHours(0, 0, 0, 0);
    const endDate = new Date(end_date).setHours(23, 59, 59, 999);
    obj.tgl_request = { [Op.between]: [startDate, endDate] };
  }

  // filter per field tgl, format: { nama_field: [start, end] }
  for (const [field, [start, end]] of Object.entries(tgl_filter)) {
    if (start && end) {
      const startDate = new Date(start).setHours(0, 0, 0, 0);
      const endDate = new Date(end).setHours(23, 59, 59, 999);
      obj[field] = { [Op.between]: [startDate, endDate] };
    }
  }

  return obj;
};

const toMonthKey = (date) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

// daftar bulan (YYYY-MM) dari start s/d end, inklusif
const listMonths = (start, end) => {
  const months = [];
  const cur = new Date(start);
  cur.setDate(1);
  cur.setHours(0, 0, 0, 0);
  const last = new Date(end);
  while (
    cur.getFullYear() < last.getFullYear() ||
    (cur.getFullYear() === last.getFullYear() &&
      cur.getMonth() <= last.getMonth())
  ) {
    months.push(toMonthKey(cur));
    cur.setMonth(cur.getMonth() + 1);
  }
  return months;
};

const TambahBahanPemakaianService = {
  getTambahBahanPemakaianService: async ({
    id,
    page,
    limit,
    start_date,
    end_date,
    status,
    status_tiket,
    search,
    id_jo,
    id_kertas,
    tgl_filter = {},
    sort_qty,
    sort_qty_field,
  }) => {
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const obj = buildWhere({
      start_date,
      end_date,
      status,
      status_tiket,
      search,
      id_jo,
      id_kertas,
      tgl_filter,
    });

    // sort qty asc/desc, field: lp (default) atau druk
    const qtyField =
      sort_qty_field === "druk"
        ? "qty_tambah_bahan_druk"
        : "qty_tambah_bahan_lp";
    const sortDir = String(sort_qty || "").toUpperCase();
    const order = ["ASC", "DESC"].includes(sortDir)
      ? [
          [qtyField, sortDir],
          ["createdAt", "DESC"],
        ]
      : [["createdAt", "DESC"]];

    const include = [
      { model: JobOrder, as: "job_order" },
      { model: MasterBarang, as: "detail_kertas" },
      { model: Users, as: "user_request" },
      { model: Users, as: "user_qc" },
      { model: Users, as: "user_gudang" },
      {
        model: TambahBahanPemakaianDefect,
        as: "tambah_bahan_pemakaian_defect",
        where: { is_active: true },
        required: false,
      },
    ];

    const includeGetAll = [
      {
        model: TambahBahanPemakaianDefect,
        as: "tambah_bahan_pemakaian_defect",
        where: { is_active: true },
        required: false,
      },
    ];

    try {
      if (page && limit) {
        const length = await TambahBahanPemakaian.count({ where: obj });
        const data = await TambahBahanPemakaian.findAll({
          order,
          limit: parseInt(limit),
          offset,
          where: obj,
        });
        return {
          status: 200,
          success: true,
          data: await withQtyPcs(data),
          total_page: Math.ceil(length / parseInt(limit)),
        };
      } else if (id) {
        const data = await TambahBahanPemakaian.findOne({
          where: { id, is_active: true },
          include,
        });
        return {
          status: 200,
          success: true,
          data: data ? await withQtyPcs(data) : null,
        };
      } else {
        const data = await TambahBahanPemakaian.findAll({
          order,
          where: obj,
          include: includeGetAll,
        });
        return {
          status: 200,
          success: true,
          data: await withQtyPcs(data),
        };
      }
    } catch (error) {
      return {
        status: 500,
        success: false,
        message: error.message,
      };
    }
  },

  // rekap per bulan (berdasarkan tgl_request), filter sama dengan get tanpa page/limit
  rekapTambahBahanPemakaianService: async ({
    start_date,
    end_date,
    status,
    status_tiket,
    search,
    id_jo,
    id_kertas,
    tgl_filter = {},
    sort_rekap_field,
    detail = true,
  }) => {
    const obj = buildWhere({
      start_date,
      end_date,
      status,
      status_tiket,
      search,
      id_jo,
      id_kertas,
      tgl_filter,
    });
    // tanpa filter status: data yang di-reject tidak ikut dihitung
    if (!status) {
      obj.status = { [Op.notIn]: ["reject qc", "reject gudang"] };
    }

    // urutan rekap defect: pcs (default), druk, atau lp
    const sortKey =
      { druk: "qty_druk", lp: "qty_lp", pcs: "qty_pcs" }[sort_rekap_field] ||
      "qty_pcs";

    try {
      const rows = await TambahBahanPemakaian.findAll({
        where: obj,
        include: [
          {
            model: TambahBahanPemakaianDefect,
            as: "tambah_bahan_pemakaian_defect",
            where: { is_active: true },
            required: false,
          },
        ],
        order: [["tgl_request", "ASC"]],
      });
      const data = await withQtyPcs(rows);

      // bulan yang ditampilkan: dari rentang tgl_request jika ada, kalau tidak dari data
      const rangeStart = start_date || tgl_filter.tgl_request?.[0];
      const rangeEnd = end_date || tgl_filter.tgl_request?.[1];
      const monthMap = {};
      const newMonth = (bulan) => ({
        bulan,
        jumlah_data: 0,
        total_qty_druk: 0,
        total_qty_lp: 0,
        total_qty_pcs: 0,
        defectMap: {},
        data: [],
      });
      if (rangeStart && rangeEnd) {
        listMonths(rangeStart, rangeEnd).forEach((m) => {
          monthMap[m] = newMonth(m);
        });
      }

      data.forEach((item) => {
        const bulan = toMonthKey(item.tgl_request || item.createdAt);
        if (!monthMap[bulan]) monthMap[bulan] = newMonth(bulan);
        const month = monthMap[bulan];
        month.jumlah_data += 1;
        if (detail) month.data.push(item);

        (item.tambah_bahan_pemakaian_defect || []).forEach((d) => {
          const key = d.id_kode_produksi
            ? `id:${d.id_kode_produksi}`
            : `kode:${d.kode || ""}|${d.deskripsi || ""}`;
          if (!month.defectMap[key]) {
            month.defectMap[key] = {
              id_kode_produksi: d.id_kode_produksi,
              kode: d.kode,
              deskripsi: d.deskripsi,
              qty_druk: 0,
              qty_lp: 0,
              qty_pcs: 0,
            };
          }
          const rekap = month.defectMap[key];
          rekap.qty_druk += d.qty_tambah_bahan_druk || 0;
          rekap.qty_lp += d.qty_tambah_bahan_lp || 0;
          rekap.qty_pcs += d.qty_pcs || 0;
          month.total_qty_druk += d.qty_tambah_bahan_druk || 0;
          month.total_qty_lp += d.qty_tambah_bahan_lp || 0;
          month.total_qty_pcs += d.qty_pcs || 0;
        });
      });

      const grandTotal = {
        jumlah_data: 0,
        total_qty_druk: 0,
        total_qty_lp: 0,
        total_qty_pcs: 0,
      };
      const grandDefectMap = {};

      // defectMap -> array terurut (paling banyak di atas) + persen terhadap total
      // sesuai field urutan (pcs/druk/lp)
      const toRekapDefect = (defectMap, totals) => {
        const total = totals[`total_${sortKey}`] || 0;
        return Object.values(defectMap)
          .map((d) => ({
            ...d,
            persen: total ? Math.round((d[sortKey] / total) * 10000) / 100 : 0,
          }))
          .sort((a, b) => b[sortKey] - a[sortKey] || b.qty_druk - a.qty_druk);
      };

      const result = Object.keys(monthMap)
        .sort()
        .map((bulan) => {
          const { defectMap, data: dataBulan, ...month } = monthMap[bulan];
          grandTotal.jumlah_data += month.jumlah_data;
          grandTotal.total_qty_druk += month.total_qty_druk;
          grandTotal.total_qty_lp += month.total_qty_lp;
          grandTotal.total_qty_pcs += month.total_qty_pcs;

          // gabungkan defect bulan ini ke rekap keseluruhan
          Object.entries(defectMap).forEach(([key, d]) => {
            if (!grandDefectMap[key]) {
              grandDefectMap[key] = { ...d, qty_druk: 0, qty_lp: 0, qty_pcs: 0 };
            }
            grandDefectMap[key].qty_druk += d.qty_druk;
            grandDefectMap[key].qty_lp += d.qty_lp;
            grandDefectMap[key].qty_pcs += d.qty_pcs;
          });

          return {
            ...month,
            persen_dari_field: sortKey,
            rekap_defect: toRekapDefect(defectMap, month),
            ...(detail && { data: dataBulan }),
          };
        });

      return {
        status: 200,
        success: true,
        data: result,
        grand_total: {
          ...grandTotal,
          persen_dari_field: sortKey,
          rekap_defect: toRekapDefect(grandDefectMap, grandTotal),
        },
      };
    } catch (error) {
      return {
        status: 500,
        success: false,
        message: error.message,
      };
    }
  },

  createTambahBahanPemakaianService: async ({
    id_jo,
    id_kertas,
    id_user_request,
    qty_tambah_bahan_lp,
    qty_tambah_bahan_druk,
    note,
    tambah_bahan_defect = [],
    transaction = null,
  }) => {
    const t = transaction || (await db.transaction());

    try {
      const dataJo = await JobOrder.findByPk(id_jo);
      if (!dataJo) {
        if (!transaction) await t.rollback();
        return {
          status_code: 404,
          success: false,
          message: "Data JO Tidak Ditemukan",
        };
      }

      const dataKertas = await MasterBarang.findByPk(id_kertas);
      if (!dataKertas) {
        if (!transaction) await t.rollback();
        return {
          status_code: 404,
          success: false,
          message: "Data Kertas Tidak Ditemukan",
        };
      }

      const dataTambahBahan = await TambahBahanPemakaian.create(
        {
          id_jo,
          id_kertas,
          id_user_request,
          no_jo: dataJo?.no_jo || null,
          nama_kertas: dataKertas?.nama_barang || null,
          qty_tambah_bahan_lp: qty_tambah_bahan_lp || 0,
          qty_tambah_bahan_druk: qty_tambah_bahan_druk || 0,
          note: note || null,
          status: "request qc",
          status_tiket: "incoming",
        },
        { transaction: t },
      );

      // defect langsung dibuat bareng parent (tidak ada fungsi "pakai" terpisah)
      if (tambah_bahan_defect && tambah_bahan_defect.length > 0) {
        const payload = tambah_bahan_defect.map((item) => ({
          id_tambah_bahan_pemakaian: dataTambahBahan.id,
          id_kode_produksi: item.id_kode_produksi || null,
          kode: item.kode || null,
          deskripsi: item.deskripsi || null,
          qty_tambah_bahan_lp: item.qty_tambah_bahan_lp || 0,
          qty_tambah_bahan_druk: item.qty_tambah_bahan_druk || 0,
        }));
        await TambahBahanPemakaianDefect.bulkCreate(payload, {
          transaction: t,
        });
      }

      if (!transaction) await t.commit();
      return {
        status_code: 200,
        success: true,
        message: "create success",
        data: dataTambahBahan,
      };
    } catch (error) {
      if (!transaction) await t.rollback();
      throw { success: false, message: error.message };
    }
  },

  editTambahBahanPemakaianService: async ({
    id,
    id_jo,
    id_kertas,
    id_user_request,
    id_user_qc,
    id_user_gudang,
    qty_tambah_bahan_lp,
    qty_tambah_bahan_druk,
    note,
    note_qc,
    note_gudang,
    status,
    status_tiket,
    tambah_bahan_defect,
    transaction = null,
  }) => {
    const t = transaction || (await db.transaction());

    try {
      const dataTambahBahan = await TambahBahanPemakaian.findByPk(id);
      if (!dataTambahBahan) {
        if (!transaction) await t.rollback();
        return {
          status_code: 404,
          success: false,
          message: "Data Tidak Ditemukan",
        };
      }

      let no_jo = dataTambahBahan.no_jo;
      let nama_kertas = dataTambahBahan.nama_kertas;

      if (id_jo) {
        const dataJo = await JobOrder.findByPk(id_jo);
        if (!dataJo) {
          if (!transaction) await t.rollback();
          return {
            status_code: 404,
            success: false,
            message: "Data JO Tidak Ditemukan",
          };
        }
        no_jo = dataJo?.no_jo || null;
      }

      if (id_kertas) {
        const dataKertas = await MasterBarang.findByPk(id_kertas);
        if (!dataKertas) {
          if (!transaction) await t.rollback();
          return {
            status_code: 404,
            success: false,
            message: "Data Kertas Tidak Ditemukan",
          };
        }
        nama_kertas = dataKertas?.nama_barang || null;
      }

      await TambahBahanPemakaian.update(
        {
          id_jo: id_jo ?? dataTambahBahan.id_jo,
          id_kertas: id_kertas ?? dataTambahBahan.id_kertas,
          id_user_request: id_user_request ?? dataTambahBahan.id_user_request,
          id_user_qc: id_user_qc ?? dataTambahBahan.id_user_qc,
          id_user_gudang: id_user_gudang ?? dataTambahBahan.id_user_gudang,
          no_jo,
          nama_kertas,
          qty_tambah_bahan_lp:
            qty_tambah_bahan_lp ?? dataTambahBahan.qty_tambah_bahan_lp,
          qty_tambah_bahan_druk:
            qty_tambah_bahan_druk ?? dataTambahBahan.qty_tambah_bahan_druk,
          note: note ?? dataTambahBahan.note,
          note_qc: note_qc ?? dataTambahBahan.note_qc,
          note_gudang: note_gudang ?? dataTambahBahan.note_gudang,
          status: status ?? dataTambahBahan.status,
          status_tiket: status_tiket ?? dataTambahBahan.status_tiket,
        },
        { where: { id }, transaction: t },
      );

      // sync child defect (edit bisa ubah semuanya, termasuk defect)
      if (tambah_bahan_defect && tambah_bahan_defect.length >= 0) {
        const existingDefects = await TambahBahanPemakaianDefect.findAll({
          where: { id_tambah_bahan_pemakaian: id, is_active: true },
          transaction: t,
        });
        const existingIds = existingDefects.map((d) => d.id);
        const payloadIds = tambah_bahan_defect
          .filter((d) => d.id)
          .map((d) => d.id);

        for (const item of tambah_bahan_defect) {
          if (item.id) {
            await TambahBahanPemakaianDefect.update(
              {
                id_kode_produksi: item.id_kode_produksi ?? null,
                kode: item.kode ?? null,
                deskripsi: item.deskripsi ?? null,
                qty_tambah_bahan_lp: item.qty_tambah_bahan_lp ?? 0,
                qty_tambah_bahan_druk: item.qty_tambah_bahan_druk ?? 0,
              },
              { where: { id: item.id }, transaction: t },
            );
          } else {
            await TambahBahanPemakaianDefect.create(
              {
                id_tambah_bahan_pemakaian: id,
                id_kode_produksi: item.id_kode_produksi || null,
                kode: item.kode || null,
                deskripsi: item.deskripsi || null,
                qty_tambah_bahan_lp: item.qty_tambah_bahan_lp || 0,
                qty_tambah_bahan_druk: item.qty_tambah_bahan_druk || 0,
              },
              { transaction: t },
            );
          }
        }

        const removedIds = existingIds.filter(
          (eid) => !payloadIds.includes(eid),
        );
        if (removedIds.length > 0) {
          await TambahBahanPemakaianDefect.update(
            { is_active: false },
            { where: { id: removedIds }, transaction: t },
          );
        }
      }

      if (!transaction) await t.commit();
      return {
        status_code: 200,
        success: true,
        message: "edit success",
      };
    } catch (error) {
      if (!transaction) await t.rollback();
      throw { success: false, message: error.message };
    }
  },

  approveQcTambahBahanPemakaianService: async ({
    id,
    id_user_qc,
    note_qc,
    transaction = null,
  }) => {
    const t = transaction || (await db.transaction());

    try {
      const dataTambahBahan = await TambahBahanPemakaian.findByPk(id);
      if (!dataTambahBahan) {
        if (!transaction) await t.rollback();
        return {
          status_code: 404,
          success: false,
          message: "Data Tidak Ditemukan",
        };
      }

      await TambahBahanPemakaian.update(
        {
          id_user_qc,
          note_qc,
          status: "approve qc",
          tgl_qc: new Date(),
        },
        { where: { id }, transaction: t },
      );

      if (!transaction) await t.commit();
      return {
        status_code: 200,
        success: true,
        message: "approve qc success",
      };
    } catch (error) {
      if (!transaction) await t.rollback();
      throw { success: false, message: error.message };
    }
  },

  approveGudangTambahBahanPemakaianService: async ({
    id,
    id_user_gudang,
    note_gudang,
    transaction = null,
  }) => {
    const t = transaction || (await db.transaction());

    try {
      const dataTambahBahan = await TambahBahanPemakaian.findByPk(id);
      if (!dataTambahBahan) {
        if (!transaction) await t.rollback();
        return {
          status_code: 404,
          success: false,
          message: "Data Tidak Ditemukan",
        };
      }

      await TambahBahanPemakaian.update(
        {
          id_user_gudang,
          note_gudang,
          status: "approve gudang",
          status_tiket: "history",
          tgl_gudang: new Date(),
        },
        { where: { id }, transaction: t },
      );

      if (!transaction) await t.commit();
      return {
        status_code: 200,
        success: true,
        message: "approve gudang success",
      };
    } catch (error) {
      if (!transaction) await t.rollback();
      throw { success: false, message: error.message };
    }
  },

  rejectQcTambahBahanPemakaianService: async ({
    id,
    id_user_qc,
    note_qc,
    transaction = null,
  }) => {
    const t = transaction || (await db.transaction());

    try {
      const dataTambahBahan = await TambahBahanPemakaian.findByPk(id);
      if (!dataTambahBahan) {
        if (!transaction) await t.rollback();
        return {
          status_code: 404,
          success: false,
          message: "Data Tidak Ditemukan",
        };
      }

      await TambahBahanPemakaian.update(
        {
          id_user_qc,
          note_qc,
          status: "reject qc",
          status_tiket: "history",
          tgl_qc: new Date(),
        },
        { where: { id }, transaction: t },
      );

      if (!transaction) await t.commit();
      return {
        status_code: 200,
        success: true,
        message: "reject qc success",
      };
    } catch (error) {
      if (!transaction) await t.rollback();
      throw { success: false, message: error.message };
    }
  },

  rejectGudangTambahBahanPemakaianService: async ({
    id,
    id_user_gudang,
    note_gudang,
    transaction = null,
  }) => {
    const t = transaction || (await db.transaction());

    try {
      const dataTambahBahan = await TambahBahanPemakaian.findByPk(id);
      if (!dataTambahBahan) {
        if (!transaction) await t.rollback();
        return {
          status_code: 404,
          success: false,
          message: "Data Tidak Ditemukan",
        };
      }

      await TambahBahanPemakaian.update(
        {
          id_user_gudang,
          note_gudang,
          status: "reject gudang",
          status_tiket: "history",
          tgl_gudang: new Date(),
        },
        { where: { id }, transaction: t },
      );

      if (!transaction) await t.commit();
      return {
        status_code: 200,
        success: true,
        message: "reject gudang success",
      };
    } catch (error) {
      if (!transaction) await t.rollback();
      throw { success: false, message: error.message };
    }
  },

  deleteTambahBahanPemakaianService: async ({ id, transaction = null }) => {
    const t = transaction || (await db.transaction());

    try {
      const dataTambahBahan = await TambahBahanPemakaian.findByPk(id);
      if (!dataTambahBahan) {
        if (!transaction) await t.rollback();
        return {
          status_code: 404,
          success: false,
          message: "Data Tidak Ditemukan",
        };
      }

      await TambahBahanPemakaian.update(
        { is_active: false },
        { where: { id }, transaction: t },
      );

      await TambahBahanPemakaianDefect.update(
        { is_active: false },
        { where: { id_tambah_bahan_pemakaian: id }, transaction: t },
      );

      if (!transaction) await t.commit();
      return {
        status_code: 200,
        success: true,
        message: "delete success",
      };
    } catch (error) {
      if (!transaction) await t.rollback();
      throw { success: false, message: error.message };
    }
  },
};

module.exports = TambahBahanPemakaianService;
