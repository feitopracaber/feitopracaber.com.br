export const BOX_SPEC_DEFAULTS = Object.freeze({
  widthMm: 260,
  depthMm: 180,
  heightMm: 45,
  wallThicknessMm: 2,
  cornerRadiusMm: 6,
  dividerRows: 2,
  dividerCols: 3,
  hasFingerNotch: true,
  layoutPreset: "custom",
  columnWidthsMm: Object.freeze([87, 87, 86]),
  rowDepthsMm: Object.freeze([90, 90]),
  hasLid: false,
  lidText: "",
  bodyColor: "white",
  lidColor: "white",
});

const LAYOUT_PRESETS = ["custom", "kitchen", "jewelry", "desk"];
const MATERIAL_COLORS = ["black", "white", "transparent"];

const FIELD_RULES = Object.freeze({
  widthMm: { min: 60, max: 600, integer: true, label: "largura", displayMin: 6, displayMax: 60, unit: "cm" },
  depthMm: { min: 60, max: 600, integer: true, label: "profundidade", displayMin: 6, displayMax: 60, unit: "cm" },
  heightMm: { min: 15, max: 250, integer: true, label: "altura", displayMin: 1.5, displayMax: 25, unit: "cm" },
  wallThicknessMm: { min: 1.2, max: 8, label: "espessura da parede" },
  cornerRadiusMm: { min: 0, max: 40, label: "raio dos cantos" },
  dividerRows: { min: 1, max: 8, integer: true, label: "linhas de divisórias" },
  dividerCols: { min: 1, max: 8, integer: true, label: "colunas de divisórias" },
});

export function validateBoxSpec(input) {
  const spec = { ...input };
  const errors = [];

  for (const [field, rule] of Object.entries(FIELD_RULES)) {
    const value = Number(spec[field]);
    if (!Number.isFinite(value) || value < rule.min || value > rule.max) {
      const min = rule.displayMin ?? rule.min;
      const max = rule.displayMax ?? rule.max;
      const unit = rule.unit ?? "mm";
      errors.push(`${rule.label}: informe um valor entre ${min} e ${max} ${unit}.`);
      continue;
    }
    if (rule.integer && !Number.isInteger(value)) {
      errors.push(`${rule.label}: informe um número inteiro.`);
      continue;
    }
    spec[field] = value;
  }

  if (typeof spec.hasFingerNotch !== "boolean") {
    errors.push("Recorte frontal: selecione sim ou não.");
  }

  if (typeof spec.hasLid !== "boolean") {
    errors.push("Tampa: selecione sim ou não.");
  }
  if (typeof spec.lidText !== "string" || spec.lidText.length > 18) {
    errors.push("O nome em relevo deve ter no máximo 18 caracteres.");
  }
  if (!MATERIAL_COLORS.includes(spec.bodyColor)) {
    errors.push("Selecione uma cor válida para o organizador.");
  }
  if (!MATERIAL_COLORS.includes(spec.lidColor)) {
    errors.push("Selecione uma cor válida para a tampa.");
  }
  if (!LAYOUT_PRESETS.includes(spec.layoutPreset)) {
    errors.push("Selecione um padrão de divisórias válido.");
  }

  validateLayoutSizes(spec.columnWidthsMm, spec.dividerCols, spec.widthMm, "larguras das colunas", errors);
  validateLayoutSizes(spec.rowDepthsMm, spec.dividerRows, spec.depthMm, "profundidades das faixas", errors);

  return { valid: errors.length === 0, errors, spec };
}

function validateLayoutSizes(sizes, expectedCount, total, label, errors) {
  if (!Array.isArray(sizes) || sizes.length !== expectedCount) {
    errors.push(`A quantidade de ${label} precisa corresponder às divisões escolhidas.`);
    return;
  }

  if (sizes.some((size) => !Number.isFinite(size) || size <= 0)) {
    errors.push(`Cada valor de ${label} precisa ser maior que zero.`);
    return;
  }

  const sum = sizes.reduce((totalSize, size) => totalSize + size, 0);
  if (Math.abs(sum - total) > 0.01) {
    errors.push(`A soma das ${label} precisa ser igual a ${Number((total / 10).toFixed(1)).toLocaleString("pt-BR")} cm.`);
  }
}
