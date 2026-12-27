const { getAbsensiFunction } = require("../../../helper/absenFunction");
const Karyawan = require("../../../model/hr/karyawanModel");
const BiodataKaryawan = require("../../../model/hr/karyawan/karyawanBiodataModel");
const PengajuanLembur = require("../../../model/hr/pengajuanLembur/pengajuanLemburModel");
const KaryawanBiodata = require("../../../model/hr/karyawan/karyawanBiodataModel");
const MasterDivisi = require("../../../model/masterData/hr/masterDivisiModel");
const MasterDepartment = require("../../../model/masterData/hr/masterDeprtmentModel");
const MasterBagianHr = require("../../../model/masterData/hr/masterBagianModel");
const MasterJabatan = require("../../../model/masterData/hr/masterJabatanModel");
const MasterGradeHr = require("../../../model/masterData/hr/masterGradeModel");
const MasterPayroll = require("../../../model/masterData/hr/masterPayrollModel");
const pengajuanLembur = require("../../../model/hr/pengajuanLembur/pengajuanLemburModel");
const PengajuanPinjaman = require("../../../model/hr/pengajuanPinjaman/pengajuanPinjamanModel");
const KaryawanPotongan = require("../../../model/hr/karyawan/karyawanPotonganModel");
const masterShift = require("../../../model/masterData/hr/masterShift/masterShiftModel");
const masterIstirahat = require("../../../model/masterData/hr/masterShift/masterIstirahatModel");
const { Op, fn, col, literal, Sequelize } = require("sequelize");
const {
  validasiTipePayroll,
} = require("../../../helper/payrollMingguanHelper");
const {
  validasiTipeKaryawanBulanan,
} = require("../../../helper/payrollBulananHelper");
const { bulatRatusan } = require("../../../helper/pembulatanFunction");

const payrollController = {
  getPayroll: async (req, res) => {
    const { id_karyawan, startDate, endDate } = req.query;

    let obj = {};
    if (id_karyawan) obj.id_karyawan = id_karyawan;

    try {
      const pengajuanLemburData = await pengajuanLembur.findAll({
        include: [
          {
            model: Karyawan,
            as: "karyawan",
          },
          {
            model: Karyawan,
            as: "karyawan_pengaju",
            include: [
              {
                model: KaryawanBiodata,
                as: "biodata_karyawan",
                include: [
                  {
                    model: MasterDepartment,
                    as: "department",
                  },
                ],
              },
            ],
          },
          {
            model: Karyawan,
            as: "karyawan_hr",
          },
        ],
        where: {
          id_karyawan: id_karyawan,
          dari: {
            [Op.between]: [
              new Date(startDate).setHours(0, 0, 0, 0),
              new Date(endDate).setHours(23, 59, 59, 999),
            ],
          },
          sampai: {
            [Op.between]: [
              new Date(startDate).setHours(0, 0, 0, 0),
              new Date(endDate).setHours(23, 59, 59, 999),
            ],
          },
        },
      });
      const karyawanData = await KaryawanBiodata.findOne({
        where: { id_karyawan: id_karyawan },
        include: [
          {
            model: KaryawanPotongan,
            as: "potongan_karyawan",
          },
          {
            model: Karyawan,
            as: "karyawan",
          },
          {
            model: MasterGradeHr,
            as: "grade",
          },
        ],
      });

      // buat tanggal sesuai format
      const resultPengajuanLebur = pengajuanLemburData.map((pengajuan) => {
        const datePengajuan = new Date(pengajuan.dari);
        const day = datePengajuan.getDate();
        const month = getMonthName((datePengajuan.getMonth() + 1).toString());
        const year = datePengajuan.getFullYear();

        return {
          tanggal_lembur: `${day}-${month}-${year}`,
          ...pengajuan.toJSON(),
        };
      });

      //ambil data dari absensi
      const absenResult = await getAbsensiFunction(startDate, endDate, obj);

      //hitung payroll berdasarkan data absensi dan pengajuan lembur
      const payroll = await hitungPayroll(
        absenResult,
        karyawanData,
        resultPengajuanLebur,
      );
      res.status(200).json({
        data: payroll,
      });
    } catch (error) {
      res.status(500).json({ msg: error.message });
    }
  },

  getPayrollAll: async (req, res) => {
    const { startDate, endDate, tipe_penggajian, tipe_karyawan } = req.query;

    // filter tipe opsional (kosong = semua tipe, perilaku lama)
    const errorTipe = validasiTipePayroll(
      tipe_penggajian,
      tipe_karyawan,
      false,
    );
    if (errorTipe) return res.status(400).json({ msg: errorTipe });

    const filterTipe = {};
    if (tipe_penggajian) filterTipe.tipe_penggajian = tipe_penggajian;
    if (tipe_karyawan) filterTipe.tipe_karyawan = tipe_karyawan;

    try {
      // 1. Ambil semua data karyawan + data yang diperlukan dalam satu query
      const dataKaryawan = await BiodataKaryawan.findAll({
        where: { id_grade: { [Op.ne]: null }, is_active: true, ...filterTipe },
        include: [
          {
            model: KaryawanPotongan,
            as: "potongan_karyawan",
          },
          {
            model: Karyawan,
            as: "karyawan",
          },
          {
            model: MasterGradeHr,
            as: "grade",
          },
          {
            model: MasterDivisi,
            as: "divisi",
          },
          {
            model: MasterDepartment,
            as: "department",
          },
          {
            model: MasterBagianHr,
            as: "bagian",
          },
          {
            model: MasterJabatan,
            as: "jabatan",
          },
        ],
      });

      // 2. Ambil semua data pengajuan lembur sekaligus
      const allPengajuanLembur = await pengajuanLembur.findAll({
        where: {
          id_karyawan: { [Op.in]: dataKaryawan.map((k) => k.id_karyawan) },
          dari: {
            [Op.between]: [
              new Date(startDate).setHours(0, 0, 0, 0),
              new Date(endDate).setHours(23, 59, 59, 999),
            ],
          },
          sampai: {
            [Op.between]: [
              new Date(startDate).setHours(0, 0, 0, 0),
              new Date(endDate).setHours(23, 59, 59, 999),
            ],
          },
        },
        include: [
          {
            model: Karyawan,
            as: "karyawan",
          },
          {
            model: Karyawan,
            as: "karyawan_pengaju",
            include: [
              {
                model: KaryawanBiodata,
                as: "biodata_karyawan",
                include: [
                  {
                    model: MasterDepartment,
                    as: "department",
                  },
                ],
              },
            ],
          },
          {
            model: Karyawan,
            as: "karyawan_hr",
          },
        ],
      });

      const dataShift = await masterShift.findAll({
        include: [
          {
            model: masterIstirahat,
            as: "istirahat",
          },
        ],
      });

      // buat tanggal sesuai format
      const resultPengajuanLebur = allPengajuanLembur.map((pengajuan) => {
        const datePengajuan = new Date(pengajuan.dari);
        const day = datePengajuan.getDate();
        const month = getMonthName((datePengajuan.getMonth() + 1).toString());
        const year = datePengajuan.getFullYear();

        return {
          tanggal_lembur: `${day}-${month}-${year}`,
          ...pengajuan.toJSON(),
        };
      });

      let dataResult = {
        periode_dari: startDate,
        periode_sampai: endDate,
        tipe_penggajian: tipe_penggajian || null,
        tipe_karyawan: tipe_karyawan || null,
        total: 0,
        detail: [],
      };

      // //ambil data dari absensi
      const absenResult = await getAbsensiFunction(startDate, endDate, {
        id_grade: { [Op.ne]: null },
        ...filterTipe,
      });

      for (let i = 0; i < dataKaryawan.length; i++) {
        const data = dataKaryawan[i];
        let obj = {};
        obj.id_karyawan = data.id_karyawan;

        // 4. Ambil data lembur dari array yang sudah ada
        const pengajuanLemburData = resultPengajuanLebur.filter(
          (lembur) => lembur.id_karyawan === data.id_karyawan,
        );

        //Ambil data lembur dari array yang sudah ada
        const absenResultFilter = absenResult.filter(
          (absen) => absen.userid === data.id_karyawan,
        );

        // hitung payroll berdasarkan data absensi dan pengajuan lembur
        const payroll = await hitungPayroll(
          absenResultFilter,
          data,
          pengajuanLemburData,
          dataShift,
        );

        dataResult.detail.push(payroll);
      }

      // Menggunakan reduce untuk menjumlahkan nilai total
      const totalSum = dataResult.detail.reduce((accumulator, currentValue) => {
        return accumulator + currentValue.summaryPayroll.sub_total;
      }, 0); // Nilai awal accumulator adalah 0

      dataResult.total = totalSum;

      res.status(200).json({
        data: dataResult,
      });
    } catch (error) {
      res.status(500).json({ msg: error.message });
    }
  },

  getPayrollBulanan: async (req, res) => {
    const { id_karyawan, startDate, endDate } = req.query;

    let obj = {};
    if (id_karyawan) obj.id_karyawan = id_karyawan;

    try {
      const karyawanData = await KaryawanBiodata.findOne({
        where: { id_karyawan: id_karyawan },
        include: [
          {
            model: MasterGradeHr,
            as: "grade",
          },
          {
            model: KaryawanPotongan,
            as: "potongan_karyawan",
          },
        ],
      });

      //ambil data dari absensi
      const absenResult = await getAbsensiFunction(startDate, endDate, obj);

      //hitung payroll berdasarkan data absensi dan pengajuan lembur
      const payroll = await hitungPayrollBulanan(absenResult, karyawanData);
      res.status(200).json({
        data: payroll,
      });
    } catch (error) {
      res.status(500).json({ msg: error.message });
    }
  },

  getPayrollBulananAll: async (req, res) => {
    const { startDate, endDate, tipe_karyawan } = req.query;

    // filter tipe opsional (kosong = semua tipe, perilaku lama).
    // tipe_penggajian tidak perlu dipilih: payroll ini selalu bulanan
    const errorTipe = validasiTipeKaryawanBulanan(tipe_karyawan, false);
    if (errorTipe) return res.status(400).json({ msg: errorTipe });

    const filterTipe = { tipe_penggajian: "bulanan" };
    if (tipe_karyawan) filterTipe.tipe_karyawan = tipe_karyawan;

    try {
      // 1. Ambil semua data karyawan + data yang diperlukan dalam satu query
      const dataKaryawan = await BiodataKaryawan.findAll({
        where: {
          id_grade: { [Op.ne]: null },
          is_active: true,
          ...filterTipe,
        },
        include: [
          {
            model: KaryawanPotongan,
            as: "potongan_karyawan",
          },
          {
            model: Karyawan,
            as: "karyawan",
          },
          {
            model: MasterGradeHr,
            as: "grade",
          },
          {
            model: MasterDivisi,
            as: "divisi",
          },
          {
            model: MasterDepartment,
            as: "department",
          },
          {
            model: MasterBagianHr,
            as: "bagian",
          },
          {
            model: MasterJabatan,
            as: "jabatan",
          },
        ],
      });

      let dataResult = {
        periode_dari: startDate,
        periode_sampai: endDate,
        tipe_penggajian: "bulanan",
        tipe_karyawan: tipe_karyawan || null,
        total: 0,
        detail: [],
      };

      // //ambil data dari absensi (hanya karyawan yang dihitung)
      const absenResult = await getAbsensiFunction(startDate, endDate, {
        id_grade: { [Op.ne]: null },
        ...filterTipe,
      });

      for (let i = 0; i < dataKaryawan.length; i++) {
        const data = dataKaryawan[i];
        let obj = {};
        obj.id_karyawan = data.id_karyawan;

        //Ambil data lembur dari array yang sudah ada
        const absenResultFilter = absenResult.filter(
          (absen) => absen.userid === data.id_karyawan,
        );

        // hitung payroll berdasarkan data absensi dan pengajuan lembur
        const payroll = await hitungPayrollBulanan(absenResultFilter, data);

        dataResult.detail.push(payroll);
      }

      // Menggunakan reduce untuk menjumlahkan nilai total
      const totalSum = dataResult.detail.reduce((accumulator, currentValue) => {
        return accumulator + currentValue.summaryPayroll.sub_total;
      }, 0); // Nilai awal accumulator adalah 0

      dataResult.total = totalSum;

      res.status(200).json({
        data: dataResult,
      });
    } catch (error) {
      res.status(500).json({ msg: error.message });
    }
  },
};

/**
 * ============================================================
 * RULE LEMBUR BARU
 * ============================================================
 * Dikategorikan berdasarkan tipePenggajianKaryawan + tipeKaryawan.
 *
 * bulanan + staff     -> lembur libur pakai rule "bulananLemburLibur";
 *                        lembur biasa TIDAK dibayar per jam, hanya
 *                        berpeluang dapat uangMakanLembur.
 * bulanan + produksi  -> lembur libur sama dengan staff; lembur biasa
 *                        tetap dibayar per jam (jam x uangLemburBiasa)
 *                        seperti formula lama, plus uangMakanLembur.
 * mingguan            -> rule sendiri (upahHarian + uangHadir di 5 jam,
 *                        mulai bayar per jam & uangMakanLembur di 5.5 jam)
 *
 * Guard SPL: kalau absen.jam_lembur !== absen.jam_lembur_spl, SEMUA
 * komponen (uangHadir, uangMakanLembur, uangLembur/uangLemburLibur,
 * upahHarian mingguan) hangus untuk absen tersebut.
 * ============================================================
 */
const hitungLemburBaru = ({
  tipePenggajianKaryawan, // "bulanan" | "mingguan"
  tipeKaryawan, // "staff" | "produksi" (dipakai khusus untuk bulanan + lembur biasa)
  jenisHariMasuk, // "Biasa" | "Libur"
  dayName, // "Senin".."Minggu" -- nama hari ASLI, bukan literal "Libur"
  shift, // "Shift 1" | "Shift 2"
  jamLembur, // jam lembur yang SUDAH dikurangi jamIstirahat
  jamLemburMentah, // absen.jam_lembur (RAW, belum dikurangi istirahat)
  jamLemburSpl, // absen.jam_lembur_spl (jam yang disetujui via SPL)
  uangHadir,
  uangMakanLembur,
  uangLemburBiasa,
  uangLemburLibur,
  upahPerHari,
}) => {
  const rincian = [];
  let total = 0;
  let dapatUpahHarian = false;

  // Guard: kalau jam lembur aktual tidak sama dengan jam yang disetujui
  // di SPL, lembur (dan semua komponen turunannya) tidak dihitung sama
  // sekali.
  if (jamLemburMentah !== jamLemburSpl) {
    return { rincian, total, dapatUpahHarian };
  }

  if (jamLembur <= 0) {
    return { rincian, total, dapatUpahHarian };
  }

  const isLiburHari = jenisHariMasuk === "Libur";
  const isSabtu = dayName === "Sabtu";

  // ------------------------------------------------------------
  // BULANAN (staff & produksi)
  // ------------------------------------------------------------
  if (tipePenggajianKaryawan === "bulanan") {
    if (!isLiburHari) {
      // --- Lembur biasa (hari kerja normal) ---
      // berhak atas uangMakanLembur kalau memenuhi threshold di bawah.
      rincian.push({
        label: "uangLembur",
        jumlah: jamLembur,
        nilai: uangLemburBiasa,
        total: jamLembur * uangLemburBiasa,
      });
      total += jamLembur * uangLemburBiasa;

      // uangMakanLembur: flat 1x kalau >= 3.5 jam, berlaku untuk staff
      // untuk produksi dapat kalau >= 2 jam
      const sabtuShift1 = isSabtu && shift === "Shift 1";
      const jamMulaiUangMakanPertama =
        sabtuShift1 && tipeKaryawan === "produksi" ? 2 : 3.5;
      if (jamLembur >= jamMulaiUangMakanPertama) {
        rincian.push({
          label: "uangMakanLembur",
          jumlah: 1,
          nilai: uangMakanLembur,
          total: uangMakanLembur,
        });
        total += uangMakanLembur;
      }
    } else {
      // --- Lembur libur ---
      // Sabtu Shift 1 punya threshold mulai-bayar-per-jam yang beda (di 7
      // jam) dibanding hari lain / Sabtu Shift 2 (mulai di 5 jam). Selain
      // itu, KHUSUS Sabtu Shift 1, tarif per jamnya juga beda:
      // - staff    -> tetap pakai uangLemburLibur
      // - produksi -> pakai uangLemburBiasa (bukan uangLemburLibur)
      const sabtuShift1 = isSabtu && shift === "Shift 1";
      const jamMulaiBayarPerJam = sabtuShift1 ? 7 : 5;
      const tarifLemburPerJam =
        sabtuShift1 && tipeKaryawan === "produksi"
          ? uangLemburBiasa
          : uangLemburLibur;

      // uangHadir muncul di 5 jam untuk kedua kasus
      if (jamLembur >= 5) {
        rincian.push({
          label: "uangHadir",
          jumlah: 1,
          nilai: uangHadir,
          total: uangHadir,
        });
        total += uangHadir;
      }

      // Mulai hitung upah lembur per jam begitu lewat threshold.
      // jika sabtu shift 1, Jam yang dibayar = total jam lembur - threshold mulai bayar.
      // jika bukan sabtu shift 1 dan hari libur, Jam yang dibayar = total jam lembur.
      if (jamLembur >= jamMulaiBayarPerJam) {
        const jamDibayar = sabtuShift1
          ? jamLembur - jamMulaiBayarPerJam
          : jamLembur;
        if (jamDibayar > 0) {
          rincian.push({
            label:
              tarifLemburPerJam === uangLemburBiasa
                ? "uangLembur"
                : "uangLemburLibur",
            jumlah: jamDibayar,
            nilai: tarifLemburPerJam,
            total: jamDibayar * tarifLemburPerJam,
          });
          total += jamDibayar * tarifLemburPerJam;
        }
      }

      // uangMakanLembur pertama di 7 jam
      if (jamLembur >= 7) {
        rincian.push({
          label: "uangMakanLembur",
          jumlah: 1,
          nilai: uangMakanLembur,
          total: uangMakanLembur,
        });
        total += uangMakanLembur;
      }

      // uangMakanLembur kedua di 10.5 jam
      if (jamLembur >= 10.5) {
        rincian.push({
          label: "uangMakanLembur",
          jumlah: 1,
          nilai: uangMakanLembur,
          total: uangMakanLembur,
        });
        total += uangMakanLembur;
      }
    }
  }

  // ------------------------------------------------------------
  // MINGGUAN
  // ------------------------------------------------------------
  else if (tipePenggajianKaryawan === "mingguan") {
    const sabtuShift1 = isSabtu && shift === "Shift 1";
    if (!isLiburHari) {
      const jamMulaiDapatUangMakanLembur = sabtuShift1 ? 10.5 : 3.5;
      // --- Lembur biasa ---
      rincian.push({
        label: "uangLembur",
        jumlah: jamLembur,
        nilai: uangLemburBiasa,
        total: jamLembur * uangLemburBiasa,
      });
      total += jamLembur * uangLemburBiasa;

      if (jamLembur >= jamMulaiDapatUangMakanLembur) {
        rincian.push({
          label: "uangMakanLembur",
          jumlah: 1,
          nilai: uangMakanLembur,
          total: uangMakanLembur,
        });
        total += uangMakanLembur;
      }
    } else {
      // --- Lembur libur (hari apapun, shift apapun) ---
      // Ini PENGGANTI cara dapat upahHarian di hari libur -- kalau tidak
      // memenuhi jamLembur >= 5, karyawan mingguan yang lembur di hari
      // libur TIDAK dapat upahHarian & uangHadir sama sekali.
      if (jamLembur >= 5) {
        rincian.push({
          label: "uangHadir",
          jumlah: 1,
          nilai: uangHadir,
          total: uangHadir,
        });
        total += uangHadir;

        rincian.push({
          label: "upahHarian",
          jumlah: 1,
          nilai: upahPerHari,
          total: upahPerHari,
        });
        total += upahPerHari;

        dapatUpahHarian = true;
      }

      // Mulai bayar per jam & uangMakanLembur di 5 jam
      if (jamLembur >= 5) {
        const jamDibayar = jamLembur - 5;
        if (jamDibayar > 0) {
          rincian.push({
            label: "uangLemburLibur",
            jumlah: jamDibayar,
            nilai: uangLemburLibur,
            total: jamDibayar * uangLemburLibur,
          });
          total += jamDibayar * uangLemburLibur;
        }
      }

      // dapat uang makan lembur setelah 12 jam
      if (jamLembur >= 10.5) {
        rincian.push({
          label: "uangMakanLembur",
          jumlah: 1,
          nilai: uangMakanLembur,
          total: uangMakanLembur,
        });
        total += uangMakanLembur;
      }
    }
  }

  return { rincian, total, dapatUpahHarian };
};

// Fungsi untuk menghitung lembur dengan memperhitungkan istirahat
const hitungPayroll = async (
  data,
  dataKaryawan,
  pengajuanLembur,
  dataShift,
) => {
  //data dari grade
  const uangHadir = dataKaryawan.grade.uang_hadir;
  const uangMakan = dataKaryawan.grade.uang_makan;
  const upahPerHari = dataKaryawan.gaji;
  const uangLemburBiasa = dataKaryawan.grade.lembur_biasa;
  const uangLemburLibur = dataKaryawan.grade.lembur_libur;
  const uangMakanLembur = dataKaryawan.grade.uang_makan_lembur;
  const uangDinas = dataKaryawan.grade.uang_dinas;
  const tunjanganKerjaMalam = dataKaryawan.grade.tunjangan_kerja_malam;
  const tunjanganKopi = dataKaryawan.grade.tunjangan_kopi;

  //data dari karyawan
  const tipePenggajianKaryawan = dataKaryawan.tipe_penggajian;
  const potonganKaryawan = dataKaryawan.potongan_karyawan;
  const tipeKaryawan = dataKaryawan.tipe_karyawan;

  const masterPayrollData = await MasterPayroll.findByPk(1);
  const pengajuanPinjaman = await PengajuanPinjaman.findOne({
    where: {
      id_karyawan: dataKaryawan.id_karyawan,
      status_pinjaman: "belum lunas",
    },
  });

  let summaryPayroll = {
    nama_karyawan: dataKaryawan.karyawan.name,
    nik: dataKaryawan.nik,
    id_karyawan: dataKaryawan.id_karyawan,
    divisi:
      dataKaryawan.divisi == null ? null : dataKaryawan.divisi?.nama_divisi,
    id_divisi: dataKaryawan.id_divisi,
    jabatan:
      dataKaryawan.jabatan == null ? null : dataKaryawan.jabatan?.nama_jabatan,
    id_jabatan: dataKaryawan.id_jabatan,
    department:
      dataKaryawan.department == null
        ? null
        : dataKaryawan.department.nama_department,
    id_department: dataKaryawan.id_department,
    jabatan:
      dataKaryawan.jabatan == null ? null : dataKaryawan.jabatan.nama_jabatan,
    tipe_karyawan: tipeKaryawan,
    tipe_penggajian: tipePenggajianKaryawan,
    rincian: [],
    upahHarianSakit: [],
    potonganPinjaman: null,
    potongan: [],
    potongan_terlambat: [],
    total_potongan: 0,
    total: 0,
    sub_total: 0,
    pembulatan: false,
    pengurangan_penambahan: 0,
    note_pengurangan_penambahan: null,
  };

  //tambah data pengajuan pinjaman
  if (pengajuanPinjaman && tipePenggajianKaryawan == "mingguan") {
    summaryPayroll.potonganPinjaman = pengajuanPinjaman;

    //pengurangan nilai ke total gaji
    //summaryPayroll.total -= pengajuanPinjaman.jumlah_cicilan;
    summaryPayroll.sub_total -= pengajuanPinjaman.jumlah_cicilan;
    summaryPayroll.total_potongan += pengajuanPinjaman.jumlah_cicilan;
  }

  //tambah data potogan dari master karyawan

  for (let iPotongan = 0; iPotongan < potonganKaryawan.length; iPotongan++) {
    const dataPotongan = potonganKaryawan[iPotongan];
    summaryPayroll.potongan.push({
      label: dataPotongan.nama_potongan,
      jumlah: 1,
      nilai: dataPotongan.jumlah_potongan,
      total: dataPotongan.jumlah_potongan,
    });

    //pengurangan nilai ke total gaji
    //summaryPayroll.total -= dataPotongan.jumlah_potongan;
    summaryPayroll.sub_total -= dataPotongan.jumlah_potongan;
    summaryPayroll.total_potongan += dataPotongan.jumlah_potongan;
  }

  const detailAbsensi = await Promise.all(
    data.map(async (absen) => {
      let payroll = {
        rincian: [],
        potongan: [],
        total: 0,
        data_pengajuan_lembur: null,
      };

      const groupedData = await pengajuanLembur.map((curr) => {
        const tanggal = curr.tanggal_lembur;

        if (tanggal == absen.tgl_keluar) {
          payroll.data_pengajuan_lembur = curr;
        }
      });

      let jamLembur = 0;
      let jamIstirahat = 0;

      const tglAbsen = absen.tgl_absen;
      let dayName = "";

      if (absen.jenis_hari_masuk == "Libur") {
        dayName = "Libur";
      } else {
        dayName = new Date(tglAbsen).toLocaleDateString("id-ID", {
          weekday: "long",
        });
      }

      // Nama hari ASLI (Senin..Minggu), dipakai khusus untuk deteksi Sabtu
      // di rule lembur baru. Dibuat terpisah dari `dayName` di atas karena
      // `dayName` sengaja diganti jadi literal "Libur" pada hari libur
      // (dipakai untuk lookup master shift), sehingga tidak bisa dipakai
      // untuk mengetahui hari apa sebenarnya.
      const namaHariAsli = new Date(tglAbsen).toLocaleDateString("id-ID", {
        weekday: "long",
      });

      jamLembur = absen.jam_lembur;

      if (
        absen.status_lembur === "Lembur Libur" ||
        absen.status_lembur === "Lembur"
      ) {
        // Catatan cleanup: perhitungan overlap shift vs jadwal istirahat
        // (getOverlap/toSeconds terhadap shiftHariIni.istirahat) yang ada
        // di versi lama dihapus karena hasilnya tidak pernah dipakai --
        // jamIstirahat selalu diambil langsung dari
        // absen.jam_istirahat_lembur, dibulatkan ke kelipatan 0.5 terdekat.
        jamIstirahat = absen.jam_istirahat_lembur;
        jamIstirahat = Math.round(jamIstirahat * 2) / 2; // bulatkan ke 0.5
        jamLembur = absen.jam_lembur - jamIstirahat;
      }

      // Perhitungan payroll
      if (
        (absen.status_absen === "masuk" &&
          (absen.status_keluar === "Keluar" ||
            absen.status_keluar === "Pulang Cepat" ||
            absen.status_keluar === "Pulang Cepat : dinas" ||
            absen.status_keluar === "Pulang Cepat : pribadi")) ||
        absen.status_absen === "dinas" ||
        absen.status_absen === "cuti tahunan" ||
        absen.status_absen === "cuti khusus"
      ) {
        //hanya untuk karyawan mingguan, dan BUKAN hari libur -- upahHarian
        //di hari libur sekarang ditentukan sepenuhnya oleh rule lembur
        //baru (lihat hitungLemburBaru) supaya tidak dobel.
        if (
          tipePenggajianKaryawan === "mingguan" &&
          absen.jenis_hari_masuk !== "Libur"
        ) {
          payroll.rincian.push({
            label: "upahHarian",
            jumlah: 1,
            nilai: upahPerHari,
            total: upahPerHari,
          });

          payroll.total += upahPerHari;
        }
        //perhitungan tunjangan uang kopi untuk karyawan bulanan
        if (
          (tipePenggajianKaryawan === "bulanan" &&
            tipeKaryawan === "produksi" &&
            absen.status_absen === "masuk" &&
            (absen.status_keluar === "Keluar" ||
              absen.status_keluar === "Pulang Cepat" ||
              absen.status_keluar === "Pulang Cepat : dinas" ||
              absen.status_keluar === "Pulang Cepat : pribadi")) ||
          absen.status_absen === "dinas"
        ) {
          payroll.rincian.push({
            label: "tunjanganKopi",
            jumlah: 1,
            nilai: tunjanganKopi,
            total: tunjanganKopi,
          });

          payroll.total += tunjanganKopi;
        }

        //untuk perhitungan terlambat & uang hadir mingguan
        if (
          tipePenggajianKaryawan === "mingguan" &&
          absen.jenis_hari_masuk == "Biasa"
        ) {
          if (
            absen.status_absen != "cuti tahunan" &&
            absen.status_absen != "cuti khusus" &&
            absen.status_absen != "izin" &&
            absen.status_absen != "sakit"
          ) {
            payroll.rincian.push({
              label: "uangHadir",
              jumlah: 1,
              nilai: uangHadir,
              total: uangHadir,
            });
          }
        }
      }

      //uang hadir untuk hari biasa & karyawan bulanan
      if (
        absen.jenis_hari_masuk == "Biasa" &&
        tipePenggajianKaryawan == "bulanan" &&
        absen.status_absen != "cuti tahunan" &&
        absen.status_absen != "cuti khusus" &&
        absen.status_absen != "izin" &&
        absen.status_absen != "sakit" &&
        absen.status_absen != "Mangkir"
      ) {
        payroll.rincian.push({
          label: "uangHadir",
          jumlah: 1,
          nilai: uangHadir,
          total: uangHadir,
        });
      }

      // ------------------------------------------------------------
      // RULE LEMBUR BARU (lihat hitungLemburBaru di atas fungsi ini)
      // ------------------------------------------------------------
      if (
        absen.status_lembur === "Lembur" ||
        absen.status_lembur === "Lembur Libur"
      ) {
        const hasilLembur = hitungLemburBaru({
          tipePenggajianKaryawan,
          tipeKaryawan,
          jenisHariMasuk: absen.jenis_hari_masuk,
          dayName: namaHariAsli,
          shift: absen.shift,
          jamLembur,
          jamLemburMentah: absen.jam_lembur,
          jamLemburSpl: absen.jam_lembur_spl,
          uangHadir,
          uangMakanLembur,
          uangLemburBiasa,
          uangLemburLibur,
          upahPerHari,
        });

        hasilLembur.rincian.forEach((item) => payroll.rincian.push(item));
        payroll.total += hasilLembur.total;
      }

      // Perhitungan sakit khusus untuk karyawan mingguan
      if (
        absen.status_absen === "sakit" &&
        tipePenggajianKaryawan === "mingguan" &&
        tipeKaryawan === "produksi"
      ) {
        summaryPayroll.upahHarianSakit.push({
          label: "upahHarianSakit",
          jumlah: `${masterPayrollData.upah_sakit}%`,
          nilai: upahPerHari,
          total: (masterPayrollData.upah_sakit * upahPerHari) / 100,
        });

        payroll.rincian.push({
          label: "upahHarianSakit",
          jumlah: `${masterPayrollData.upah_sakit}%`,
          nilai: upahPerHari,
          total: (masterPayrollData.upah_sakit * upahPerHari) / 100,
        });

        payroll.total += (masterPayrollData.upah_sakit * upahPerHari) / 100;
        summaryPayroll.total +=
          (masterPayrollData.upah_sakit * upahPerHari) / 100;
        summaryPayroll.sub_total +=
          (masterPayrollData.upah_sakit * upahPerHari) / 100;
      }

      // Perhitungan tunjangan kerja malam khusus untuk karyawan mingguan
      if (absen.shift === "Shift 2" && tipePenggajianKaryawan === "mingguan") {
        payroll.rincian.push({
          label: "tunjanganKerjaMalam",
          jumlah: 1,
          nilai: tunjanganKerjaMalam,
          total: tunjanganKerjaMalam,
        });
        payroll.total += tunjanganKerjaMalam;
      }
      // Gabungkan rincian payroll ke summaryPayroll
      payroll.rincian.forEach((item) => {
        if (item.label != "upahHarianSakit") {
          if (!summaryPayroll.rincian[item.label]) {
            summaryPayroll.rincian[item.label] = {
              jumlah: 0,
              nilai: item.nilai,
              total: 0,
            };
          }
          summaryPayroll.rincian[item.label].jumlah += item.jumlah;
          summaryPayroll.rincian[item.label].nilai = item.nilai;
          summaryPayroll.rincian[item.label].total += item.total;
          summaryPayroll.total += item.total;
          summaryPayroll.sub_total += item.total;
        }
      });

      // Tambahkan payroll ke dalam data absen
      return { ...absen, lama_istirahat: jamIstirahat, payroll };
    }),
  );

  // Ubah rincian summaryPayroll menjadi array
  summaryPayroll.rincian = Object.entries(summaryPayroll.rincian).map(
    ([label, { jumlah, nilai, total }]) => ({ label, jumlah, nilai, total }),
  );

  // yang dibulatkan itemnya, lalu total dijumlah dari item yang sudah bulat,
  // supaya rincian dan total selalu cocok
  const totalBayaran =
    bulatkanItem(summaryPayroll.rincian) +
    bulatkanItem(summaryPayroll.upahHarianSakit);
  const totalPotongan = bulatkanItem(summaryPayroll.potongan);
  terapkanTotalBulat(summaryPayroll, totalBayaran, totalBayaran, totalPotongan);

  return { summaryPayroll, detailAbsensi };
};

// Fungsi untuk menghitung lembur dengan memperhitungkan istirahat
const hitungPayrollBulanan = async (data, dataKaryawan) => {
  const gajiBulanan = dataKaryawan.gaji;
  const potonganKaryawan = dataKaryawan.potongan_karyawan;
  const tipePenggajianKaryawan = dataKaryawan.tipe_penggajian;
  const tipeKaryawan = dataKaryawan.tipe_karyawan;
  const masterPayrollData = await MasterPayroll.findByPk(1);
  const pengajuanPinjaman = await PengajuanPinjaman.findOne({
    where: {
      id_karyawan: dataKaryawan.id_karyawan,
      status_pinjaman: "belum lunas",
    },
  });

  const hasilLamaKerja = hitungTahunDari(dataKaryawan.tahun_mulai_tmk);

  const lamaKerja =
    dataKaryawan.tahun_mulai_tmk == null ||
    dataKaryawan.tahun_mulai_tmk == "" ||
    dataKaryawan.tahun_mulai_tmk == undefined
      ? 0
      : hasilLamaKerja;

  let summaryPayroll = {
    nama_karyawan: dataKaryawan.karyawan.name,
    nik: dataKaryawan.nik,
    id_karyawan: dataKaryawan.id_karyawan,
    divisi:
      dataKaryawan.divisi == null ? null : dataKaryawan.divisi?.nama_divisi,
    id_divisi: dataKaryawan.id_divisi,
    jabatan:
      dataKaryawan.jabatan == null ? null : dataKaryawan.jabatan?.nama_jabatan,
    id_jabatan: dataKaryawan.id_jabatan,
    department:
      dataKaryawan.department == null
        ? null
        : dataKaryawan.department.nama_department,
    id_department: dataKaryawan.id_department,
    jabatan:
      dataKaryawan.jabatan == null ? null : dataKaryawan.jabatan.nama_jabatan,
    tipe_karyawan: tipeKaryawan,
    tipe_penggajian: tipePenggajianKaryawan,
    gaji: gajiBulanan,
    potonganPinjaman: null,
    potonganSakit: [],
    potonganIzin: [],
    potonganMangkir: [],
    potongan: [],
    potongan_terlambat: [],
    total_potongan: 0,
    tmk: lamaKerja * 10000,
    sub_total: gajiBulanan + lamaKerja * 10000,
    total: gajiBulanan,
    pembulatan: false,
    pengurangan_penambahan: 0,
    note_pengurangan_penambahan: null,
  };

  if (pengajuanPinjaman) {
    summaryPayroll.potonganPinjaman = pengajuanPinjaman;

    //penambahan nilai ke total potongan
    summaryPayroll.total_potongan += pengajuanPinjaman.jumlah_cicilan;
    summaryPayroll.sub_total -= pengajuanPinjaman.jumlah_cicilan;

    //pengurangan nilai ke total gaji
    // summaryPayroll.total -= pengajuanPinjaman.jumlah_cicilan;
  }

  const detailAbsensi = await Promise.all(
    data.map(async (absen) => {
      let payroll = {
        rincian: [],
        total: 0,
      };

      // Perhitungan sakit
      if (absen.status_absen === "sakit") {
        // jika tipe karyawan produksi di bayarannya 75% jika staff maka tidakk ada potongan
        if (tipeKaryawan == "produksi") {
          summaryPayroll.potonganSakit.push({
            label: "potonganSakit",
            jumlah: `${masterPayrollData.upah_sakit}%`,
            nilai: `${masterPayrollData.upah_sakit}% x ${gajiBulanan} / 26 `,
            total: Math.floor(
              (masterPayrollData.upah_sakit * gajiBulanan) / 100 / 26,
            ),
          });

          //penambahan nilai ke total potongan
          summaryPayroll.total_potongan += Math.floor(
            (masterPayrollData.upah_sakit * gajiBulanan) / 100 / 26,
          );
          summaryPayroll.sub_total -= Math.floor(
            (masterPayrollData.upah_sakit * gajiBulanan) / 100 / 26,
          );
        }

        //pengurangan nilai ke total gaji
        // summaryPayroll.total -= Math.floor(
        //   (masterPayrollData.upah_sakit * gajiBulanan) / 100 / 26,
        // );
      }
      // Perhitungan izin
      if (absen.status_absen === "izin") {
        summaryPayroll.potonganIzin.push({
          label: "potonganIzin",
          jumlah: 1,
          nilai: `${gajiBulanan} / 26`,
          total: Math.floor(gajiBulanan / 26),
        });

        summaryPayroll.total_potongan += Math.floor(gajiBulanan / 26);
        summaryPayroll.sub_total -= Math.floor(gajiBulanan / 26);
        // summaryPayroll.total -= Math.floor(gajiBulanan / 26);
      }

      // Perhitungan izin
      if (absen.status_absen?.toLowerCase() == "mangkir") {
        summaryPayroll.potonganMangkir.push({
          label: "potonganMangkir",
          jumlah: 1,
          nilai: `${gajiBulanan} / 26`,
          total: Math.floor(gajiBulanan / 26),
        });

        summaryPayroll.total_potongan += Math.floor(gajiBulanan / 26);
        summaryPayroll.sub_total -= Math.floor(gajiBulanan / 26);
        // summaryPayroll.total -= Math.floor(gajiBulanan / 26);
      }

      // if (
      //   absen.status_masuk === "Terlambat " ||
      //   absen.status_masuk === "Terlambat : Pribadi"
      // ) {
      //   const jumlahPotonganterlambat = (gajiBulanan / 26 / 7).toFixed(0);

      //   const findTerlambat = summaryPayroll.potongan_terlambat.find(
      //     (dataT) => dataT.label === "potonganTerlambat"
      //   );
      //   if (!findTerlambat) {
      //     summaryPayroll.potongan_terlambat.push({
      //       label: "potonganTerlambat",
      //       jumlah: absen.menit_terlambat,
      //       nilai: jumlahPotonganterlambat,
      //       total: absen.menit_terlambat * jumlahPotonganterlambat,
      //     });
      //   } else {
      //     findTerlambat.jumlah += absen.menit_terlambat;
      //     findTerlambat.total +=
      //       absen.menit_terlambat * jumlahPotonganterlambat;
      //   }

      //   //pengurangan nilai ke total gaji
      //   // summaryPayroll.total -= absen.menit_terlambat * jumlahPotonganterlambat;
      //   summaryPayroll.sub_total -=
      //     absen.menit_terlambat * jumlahPotonganterlambat;
      //   summaryPayroll.total_potongan +=
      //     absen.menit_terlambat * jumlahPotonganterlambat;
      // }

      if (
        absen.status_keluar === "Pulang Cepat" ||
        absen.status_keluar === "Pulang Cepat : Pribadi"
      ) {
        const jumlahPotonganPulangCepat = (gajiBulanan / 26 / 7).toFixed(0);

        const findTerlambat = summaryPayroll.potongan_terlambat.find(
          (dataT) => dataT.label === "potonganPulangCepat",
        );
        if (!findTerlambat) {
          summaryPayroll.potongan_terlambat.push({
            label: "potonganPulangCepat",
            jumlah: absen.menit_pulang_cepat,
            nilai: jumlahPotonganPulangCepat,
            total: absen.menit_pulang_cepat * jumlahPotonganPulangCepat,
          });
        } else {
          findTerlambat.jumlah += absen.menit_pulang_cepat;
          findTerlambat.total +=
            absen.menit_pulang_cepat * jumlahPotonganPulangCepat;
        }

        //pengurangan nilai ke total gaji
        // summaryPayroll.total -=
        //   absen.menit_pulang_cepat * jumlahPotonganPulangCepat;
        summaryPayroll.sub_total -=
          absen.menit_pulang_cepat * jumlahPotonganPulangCepat;
        summaryPayroll.total_potongan +=
          absen.menit_pulang_cepat * jumlahPotonganPulangCepat;
      }

      // Tambahkan payroll ke dalam data absen
      return { ...absen, payroll };
    }),
  );
  // yang dibulatkan itemnya, lalu total dijumlah dari item yang sudah bulat,
  // supaya rincian dan total selalu cocok
  const totalPotongan =
    bulatkanItem(summaryPayroll.potonganSakit) +
    bulatkanItem(summaryPayroll.potonganIzin) +
    bulatkanItem(summaryPayroll.potonganMangkir) +
    bulatkanItem(summaryPayroll.potongan) +
    bulatkanItem(summaryPayroll.potongan_terlambat);
  const totalGaji = bulatRatusan(gajiBulanan);
  terapkanTotalBulat(
    summaryPayroll,
    totalGaji,
    totalGaji + summaryPayroll.tmk,
    totalPotongan,
  );

  return { summaryPayroll, detailAbsensi };
};

function getMonthName(monthString) {
  const months = [
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
  ];

  const monthNumber = parseInt(monthString);

  if (monthNumber < 1 || monthNumber > 12) {
    return "Bulan tidak valid";
  } else {
    return months[monthNumber - 1];
  }
}

// bulatkan total tiap item ke ratusan terdekat, return jumlah semua item
function bulatkanItem(items) {
  return items.reduce((jumlah, item) => {
    item.total = bulatRatusan(item.total);
    return jumlah + item.total;
  }, 0);
}

// isi total, total_potongan & sub_total dari item yang sudah dibulatkan.
// cicilan pinjaman sengaja tidak dibulatkan karena mengurangi sisa pinjaman.
function terapkanTotalBulat(summaryPayroll, total, pendapatan, totalPotongan) {
  const subTotalAsli = summaryPayroll.sub_total;
  const cicilan = summaryPayroll.potonganPinjaman?.jumlah_cicilan || 0;

  summaryPayroll.total = total;
  summaryPayroll.total_potongan = totalPotongan + cicilan;
  summaryPayroll.sub_total = bulatRatusan(
    pendapatan - summaryPayroll.total_potongan,
  );
  summaryPayroll.pembulatan = summaryPayroll.sub_total !== subTotalAsli;
}

function hitungTahunDari(tahun) {
  const sekarang = new Date();
  return sekarang.getFullYear() - Number(tahun);
}

module.exports = payrollController;
