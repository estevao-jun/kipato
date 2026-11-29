// Kipato: tax and deduction rates (monthly figures, in KSh)
// Update this file when the rules change, then change "lastChecked".

const KIPATO_RATES = {
  lastChecked: "2026-11-29",

  // PAYE bands on monthly taxable pay. "upTo" is the top of each band.
  payeBands: [
    { upTo: 24000, rate: 0.10 },
    { upTo: 32333, rate: 0.25 },
    { upTo: 500000, rate: 0.30 },
    { upTo: 800000, rate: 0.325 },
    { upTo: Infinity, rate: 0.35 }
  ],

  personalRelief: 2400,
  insuranceRelief: { rate: 0.15, maxPerMonth: 5000 },

  nssf: { rate: 0.06, lowerLimit: 9000, upperLimit: 108000 },
  shif: { rate: 0.0275, minimum: 300 },
  housingLevy: { rate: 0.015 }
};

const KIPATO_RATES_BY_YEAR = {
  2024: {
    lastChecked: "2024-12-01",
    payeBands: [
      { upTo: 24000, rate: 0.10 },
      { upTo: 32333, rate: 0.25 },
      { upTo: 500000, rate: 0.30 },
      { upTo: 800000, rate: 0.325 },
      { upTo: Infinity, rate: 0.35 }
    ],
    personalRelief: 2400,
    nssf: { rate: 0.06, lowerLimit: 9000, upperLimit: 108000 },
    shif: { rate: 0.0275, minimum: 300 },
    housingLevy: { rate: 0.015 }
  },
  2025: {
    lastChecked: "2025-12-01",
    payeBands: [
      { upTo: 24000, rate: 0.10 },
      { upTo: 32333, rate: 0.25 },
      { upTo: 500000, rate: 0.30 },
      { upTo: 800000, rate: 0.325 },
      { upTo: Infinity, rate: 0.35 }
    ],
    personalRelief: 2400,
    nssf: { rate: 0.06, lowerLimit: 9000, upperLimit: 108000 },
    shif: { rate: 0.0275, minimum: 300 },
    housingLevy: { rate: 0.015 }
  },
  2026: {
    lastChecked: "2026-11-29"
  }
};

