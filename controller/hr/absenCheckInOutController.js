const { Op, fn, col, literal, Sequelize } = require("sequelize");
const absensi = require("../../model/hr/absenModel");
const Karyawan = require("../../model/hr/karyawanModel");
const KaryawanBiodata = require("../../model/hr/karyawan/karyawanBiodataModel");
const CheckInOutLog = require("../../model/hr/absenCheckInOutLogModel");
const User = require("../../model/userModel");
const db = require("../../config/database");

const ACTION_LOG = ["add", "update", "delete"];

const validasiNote = (note) =>
  typeof note === "string" && note.trim() ? null : "note wajib diisi";

// tulis log di transaksi yang sama dengan action-nya:
// kalau log gagal, action ikut dibatalkan
const simpanLog = (req, t, { action, note, userid, lama, baru }) => {
  if (!ACTION_LOG.includes(action))
    throw new Error(`action log tidak valid: ${action}`);
  const ip =
    req.headers["x-forwarded-for"]?.split(",")[0].trim() || req.ip || null;
  return CheckInOutLog.create(
    {
      action,
      note: note.trim(),
      userid,
      checktime_lama: lama?.checktime ?? null,
      checktype_lama: lama?.checktype ?? null,
      checktime_baru: baru?.checktime ?? null,
      checktype_baru: baru?.checktype ?? null,
      id_user: req.user?.id ?? null,
      id_karyawan_user: req.user?.id_karyawan ?? null,
      nama_user: req.user?.name ?? null,
      ip_address: ip ? String(ip).slice(0, 64) : null,
      user_agent: req.headers["user-agent"]?.slice(0, 255) ?? null,
    },
    { transaction: t },
  );
};

const AbsensiCheckInOutController = {
  getAbsensiCheckinOut: async (req, res) => {
    const { id_karyawan, startDate, endDate } = req.query;

    const fromDateUTC = new Date(`${startDate}T00:00:00.000Z`); // Awal hari UTC
    const toDateMasukUTC = new Date(`${endDate}T23:59:59.999Z`);

    let obj = { is_active: true };
    let obj2 = {};
    if (id_karyawan) {
      (obj.userid = id_karyawan), (obj2.id_karyawan = id_karyawan);
    }
    if (startDate && endDate)
      obj.checktime = { [Op.between]: [fromDateUTC, toDateMasukUTC] };

    try {
      const karyawanBiodata = await KaryawanBiodata.findAll({
        where: obj2,
      });

      // Ekstrak id_karyawan dari hasil query
      const karyawanIds = karyawanBiodata.map((biodata) => biodata.id_karyawan);
      const karyawan = await Karyawan.findAll({
        where: {
          userid: {
            [Op.in]: karyawanIds, // Gunakan array id_karyawan
          },
        },
      });

      const absenResult = await absensi.findAll({
        where: obj,
      });

      let dataResult = [];
      for (let i = 0; i < absenResult.length; i++) {
        const dataAbsen = absenResult[i];
        const waktuCheck = new Date(dataAbsen.checktime);

        const tglCheck = `${waktuCheck.getUTCDate()}-${
          waktuCheck.getUTCMonth() + 1
        }-${waktuCheck.getFullYear()}`;

        const jamCheck = `${waktuCheck.getUTCHours()}:${waktuCheck.getUTCMinutes()}:${waktuCheck.getUTCSeconds()}`;

        // Cari data karyawan berdasarkan id_karyawan
        const resultFindKaryawan = karyawan.find(
          (data) => data.userid === dataAbsen.userid
        );
        // Cari data biodata berdasarkan id_karyawan
        const resultFindBiodata = karyawanBiodata.find(
          (data) => data.id_karyawan === dataAbsen.userid
        );

        dataResult.push({
          userid: dataAbsen.userid,
          nama:
            resultFindKaryawan?.name == undefined
              ? "NO NAME"
              : resultFindKaryawan.name,
          checkTime: dataAbsen.checktime,
          tglCheck: `${tglCheck} ${jamCheck}`,
          checkType: dataAbsen.checktype == "0" ? "Masuk" : "Keluar",
          is_active: dataAbsen.is_active,
        });
      }
      res.status(200).json({ data: dataResult });
    } catch (error) {
      res.status(500).json({ msg: error.message });
    }
  },

  createAbsensiCheckinOut: async (req, res) => {
    const { id_karyawan, type_check, date, jam, note } = req.body;

    const errorNote = validasiNote(note);
    if (errorNote) return res.status(400).json({ msg: errorNote });
    if (!id_karyawan || type_check == null || !date || !jam)
      return res
        .status(400)
        .json({ msg: "id_karyawan, type_check, date, dan jam wajib diisi" });

    const dateCheck = new Date(`${date}T${jam}Z`);
    if (isNaN(dateCheck))
      return res.status(400).json({ msg: "format date / jam tidak valid" });

    const t = await db.transaction();

    try {
      const absenResult = await absensi.create(
        {
          userid: id_karyawan,
          checktype: type_check,
          checktime: dateCheck,
        },
        { transaction: t }
      );

      await simpanLog(req, t, {
        action: "add",
        note,
        userid: id_karyawan,
        baru: absenResult,
      });

      await t.commit();
      res.status(200).json({ data: absenResult });
    } catch (error) {
      await t.rollback();
      res.status(500).json({ msg: error.message });
    }
  },

  updateAbsensiCheckinOut: async (req, res) => {
    const { id_karyawan, checktime, type_check, date, jam, note } = req.body;

    const errorNote = validasiNote(note);
    if (errorNote) return res.status(400).json({ msg: errorNote });
    if (!id_karyawan || !checktime)
      return res
        .status(400)
        .json({ msg: "id_karyawan dan checktime wajib diisi" });

    let obj = {};
    if (type_check != null) obj.checktype = type_check;
    if (date && jam) {
      const dateCheck = new Date(`${date}T${jam}Z`);
      if (isNaN(dateCheck))
        return res.status(400).json({ msg: "format date / jam tidak valid" });
      obj.checktime = dateCheck;
    }
    if (!Object.keys(obj).length)
      return res.status(400).json({ msg: "tidak ada data yang diubah" });

    const t = await db.transaction();
    try {
      const dataLama = await absensi.findOne({
        where: { userid: id_karyawan, checktime: checktime, is_active: true },
        transaction: t,
        lock: t.LOCK.UPDATE,
      });
      if (!dataLama) {
        await t.rollback();
        return res.status(404).json({ msg: "data absen tidak ditemukan" });
      }
      const lama = dataLama.toJSON();

      await absensi.update(obj, {
        where: {
          userid: id_karyawan,
          checktime: checktime,
        },
        transaction: t,
      });

      await simpanLog(req, t, {
        action: "update",
        note,
        userid: id_karyawan,
        lama,
        baru: { ...lama, ...obj },
      });

      await t.commit();
      res.status(200).json({ msg: "update success" });
    } catch (error) {
      await t.rollback();
      res.status(500).json({ msg: error.message });
    }
  },
  deleteAbsensiCheckinOut: async (req, res) => {
    const { id_karyawan, checktime, note } = req.body;

    const errorNote = validasiNote(note);
    if (errorNote) return res.status(400).json({ msg: errorNote });
    if (!id_karyawan || !checktime)
      return res
        .status(400)
        .json({ msg: "id_karyawan dan checktime wajib diisi" });

    const t = await db.transaction();
    try {
      const dataLama = await absensi.findOne({
        where: { userid: id_karyawan, checktime: checktime, is_active: true },
        transaction: t,
        lock: t.LOCK.UPDATE,
      });
      if (!dataLama) {
        await t.rollback();
        return res.status(404).json({ msg: "data absen tidak ditemukan" });
      }

      await absensi.update(
        { is_active: false },
        {
          where: {
            userid: id_karyawan,
            checktime: checktime,
          },
          transaction: t,
        }
      );

      await simpanLog(req, t, {
        action: "delete",
        note,
        userid: id_karyawan,
        lama: dataLama,
      });

      await t.commit();
      res.status(200).json({ msg: "delete success" });
    } catch (error) {
      await t.rollback();
      res.status(500).json({ msg: error.message });
    }
  },

  getAbsensiCheckinOutLog: async (req, res) => {
    const { id_karyawan, action, id_user, startDate, endDate, page, limit } =
      req.query;

    let obj = {};
    if (id_karyawan) obj.userid = id_karyawan;
    if (action) obj.action = action;
    if (id_user) obj.id_user = id_user;
    // filter berdasarkan waktu action (WIB)
    if (startDate && endDate)
      obj.createdAt = {
        [Op.between]: [
          new Date(`${startDate}T00:00:00.000+07:00`),
          new Date(`${endDate}T23:59:59.999+07:00`),
        ],
      };

    const options = {
      where: obj,
      order: [
        ["createdAt", "DESC"],
        ["id", "DESC"],
      ],
      include: [
        { model: Karyawan, as: "karyawan", attributes: ["userid", "name"] },
        { model: User, as: "user", attributes: ["id", "nama", "email"] },
      ],
    };

    try {
      if (page && limit) {
        const { count, rows } = await CheckInOutLog.findAndCountAll({
          ...options,
          limit: parseInt(limit),
          offset: (parseInt(page) - 1) * parseInt(limit),
        });
        return res.status(200).json({
          data: rows,
          total_page: Math.ceil(count / parseInt(limit)),
        });
      }
      const data = await CheckInOutLog.findAll(options);
      res.status(200).json({ data });
    } catch (error) {
      res.status(500).json({ msg: error.message });
    }
  },
};

module.exports = AbsensiCheckInOutController;
