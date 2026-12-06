export const siteConfig = Object.freeze({
  domain: "https://feitopracaber.com.br",
  whatsappNumber: "",
  email: "",
  pricing: Object.freeze({
    filamentPricePerKgBrl: 125,
    filamentDensityGramsPerCm3: 1.24,
    materialWasteFactor: 1.18,
    printRateGramsPerHour: 26,
    machineCostPerHourBrl: 4,
    laborCostBrl: 15,
    markupFactor: 1.6,
    minimumPriceBrl: 35,
    estimateRangeFactor: 0.18,
    transparentMaterialFactor: 1.15,
  }),
  socials: Object.freeze({
    instagram: "https://www.instagram.com/feitopracaber/",
    tiktok: "",
    pinterest: "",
  }),
});

export function getWhatsAppUrl(message) {
  const phone = siteConfig.whatsappNumber.replace(/\D/g, "");
  if (!/^\d{8,15}$/.test(phone)) return null;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}
