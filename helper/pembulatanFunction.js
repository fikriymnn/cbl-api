// bulatkan ke atas, maksimal 2 angka di belakang koma: 5.543222 -> 5.55
// toFixed(6) membuang sisa floating point dulu, supaya 5.540000000000006
// tetap 5.54 (bukan naik jadi 5.55)
const bulatKeAtas2Desimal = (nilai) =>
  Math.ceil(Number((Number(nilai || 0) * 100).toFixed(6))) / 100;

// bulatkan rupiah ke ratusan terdekat: 2.748 -> 2.700, 2.750 -> 2.800
const bulatRatusan = (nilai) => {
  const angka = Number(nilai || 0);
  const hasil = Math.round(Math.abs(angka) / 100) * 100;
  return angka < 0 && hasil !== 0 ? -hasil : hasil;
};

module.exports = { bulatKeAtas2Desimal, bulatRatusan };
