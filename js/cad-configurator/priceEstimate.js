import { siteConfig } from "../config.js";

const MATERIAL_FACTORS = {
  black: 1,
  white: 1,
  transparent: siteConfig.pricing.transparentMaterialFactor,
};

function calculateMaterialVolumeMm3(spec) {
  const wall = spec.wallThicknessMm;
  const innerWidth = Math.max(0, spec.widthMm - 2 * wall);
  const innerDepth = Math.max(0, spec.depthMm - 2 * wall);
  const wallHeight = Math.max(0, spec.heightMm - wall);
  const base = spec.widthMm * spec.depthMm * wall;
  const shell = Math.max(0, 2 * (spec.widthMm + spec.depthMm) - 4 * wall) * wallHeight * wall;
  const dividers = (
    Math.max(0, spec.dividerCols - 1) * innerDepth +
    Math.max(0, spec.dividerRows - 1) * innerWidth
  ) * wallHeight * wall;
  const bodyVolume = (base + shell + dividers) * MATERIAL_FACTORS[spec.bodyColor];
  const lidVolume = spec.hasLid
    ? (innerWidth * innerDepth * wall + spec.lidText.trim().length * 30) * MATERIAL_FACTORS[spec.lidColor]
    : 0;

  return bodyVolume + lidVolume;
}

function roundToFive(value) {
  return Math.round(value / 5) * 5;
}

export function estimatePrice(spec) {
  const pricing = siteConfig.pricing;
  const materialVolumeCm3 = calculateMaterialVolumeMm3(spec) / 1000;
  const grams = materialVolumeCm3 * pricing.filamentDensityGramsPerCm3 * pricing.materialWasteFactor;
  const materialCost = (grams / 1000) * pricing.filamentPricePerKgBrl;
  const printHours = grams / pricing.printRateGramsPerHour;
  const productionCost = materialCost + printHours * pricing.machineCostPerHourBrl + pricing.laborCostBrl;
  const centerBrl = Math.max(pricing.minimumPriceBrl, productionCost * pricing.markupFactor);
  const lowBrl = Math.max(
    pricing.minimumPriceBrl,
    roundToFive(centerBrl * (1 - pricing.estimateRangeFactor)),
  );
  const highBrl = Math.max(
    lowBrl,
    roundToFive(centerBrl * (1 + pricing.estimateRangeFactor)),
  );

  return { lowBrl, highBrl, grams, printHours };
}
