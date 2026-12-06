import { validateBoxSpec } from "./cad-configurator/boxSpec.js";
import { distribute } from "./cad-configurator/layoutUtils.js";
import { LAYOUT_PRESETS } from "./cad-configurator/layoutPresets.js";
import { createBoxRenderer } from "./cad-configurator/boxRenderer3D.js";
import { estimatePrice } from "./cad-configurator/priceEstimate.js";
import { getWhatsAppUrl } from "./config.js";

const params = new URLSearchParams(window.location.search);
const orderError = document.querySelector("#order-error");
const orderContent = document.querySelector("#order-content");
const form = document.querySelector("#confirmation-form");
const previewCanvas = document.querySelector("#box-render-canvas");
const formError = document.querySelector("#confirmation-error");
const resultPanel = document.querySelector("#confirmation-result");
const resultDetail = document.querySelector("#confirmation-result-detail");
const deliveryForm = document.querySelector("#delivery-form");
const whatsappError = document.querySelector("#whatsapp-error");
const dimensionsLabel = document.querySelector("#box-dimensions");
const calculationSummary = document.querySelector("#calculation-summary");
const priceOutput = document.querySelector("#estimated-price");
const priceDetails = document.querySelector("#price-details");
const reviewCheckbox = document.querySelector("#measurements-reviewed");
const sideClearanceInput = document.querySelector("#sideClearanceCm");
const heightClearanceInput = document.querySelector("#heightClearanceCm");
const dimensionInputs = {
  width: document.querySelector("#confirmWidthCm"),
  depth: document.querySelector("#confirmDepthCm"),
  height: document.querySelector("#confirmHeightCm"),
};
const labels = {
  width: document.querySelector("#width-label"),
  depth: document.querySelector("#depth-label"),
  height: document.querySelector("#height-label"),
};
const defaults = { side: 4, height: 2 };
const COLORS = { black: "preto", white: "branco", transparent: "transparente" };
const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

function showLoadError(message) {
  orderError.textContent = message;
  orderError.hidden = false;
}

function parseCentimeters(value) {
  const centimeters = Number(value);
  if (!Number.isFinite(centimeters) || !Number.isInteger(centimeters * 10)) return null;
  return centimeters * 10;
}

function formatCentimeters(sizeMm, digits = 1) {
  return Number((sizeMm / 10).toFixed(digits)).toLocaleString("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
}

function formatDimension(value) {
  return `${formatCentimeters(value)} cm`;
}

function readSpecFromUrl() {
  const serialized = params.get("spec");
  if (!serialized) {
    showLoadError("Não encontramos a configuração da peça. Volte ao configurador para começar.");
    return null;
  }

  let parsed;
  try {
    parsed = JSON.parse(serialized);
  } catch {
    showLoadError("A configuração recebida não pôde ser lida. Volte ao configurador e tente novamente.");
    return null;
  }

  const result = validateBoxSpec(parsed);
  if (!result.valid) {
    showLoadError(`A configuração precisa ser refeita: ${result.errors[0]}`);
    return null;
  }
  return result.spec;
}

const initialSpec = readSpecFromUrl();
if (initialSpec && form instanceof HTMLFormElement && previewCanvas instanceof HTMLCanvasElement) {
  orderContent.hidden = false;
  const renderer = createBoxRenderer(previewCanvas);
  const returnUrl = `./index.html?${new URLSearchParams({ spec: JSON.stringify(initialSpec) })}#configurador`;
  document.querySelectorAll(".js-back-to-config").forEach((link) => {
    link.href = returnUrl;
  });
  initializeConfirmation(initialSpec, renderer);
}

function initializeConfirmation(initialSpec, renderer) {
  let mode = "box";
  let clearance = { ...defaults };
  let boxDimensions = {
    width: initialSpec.widthMm,
    depth: initialSpec.depthMm,
    height: initialSpec.heightMm,
  };
  let spaceDimensions = {
    width: initialSpec.widthMm + clearance.side,
    depth: initialSpec.depthMm + clearance.side,
    height: initialSpec.heightMm + clearance.height,
  };
  let currentSpec = initialSpec;
  let lidOpen = false;
  const lidToggle = document.querySelector("#lid-view-toggle");
  const whatsappReady = getWhatsAppUrl("") !== null;
  const sendOrderButton = deliveryForm.querySelector('button[type="submit"]');

  if (!whatsappReady) {
    whatsappError.textContent =
      "O WhatsApp da loja ainda não está configurado. Informe o número com DDI e DDD em js/config.js para ativar este envio.";
    whatsappError.hidden = false;
    deliveryForm.querySelectorAll("input").forEach((input) => {
      input.disabled = true;
    });
    sendOrderButton.disabled = true;
  }

  function buildWhatsAppMessage(contact) {
    const estimate = estimatePrice(currentSpec);
    const measureLines = mode === "space"
      ? [
          `Espaço interno informado: ${formatDimension(spaceDimensions.width)} × ${formatDimension(spaceDimensions.depth)} × ${formatDimension(spaceDimensions.height)}`,
          `Folga lateral total: ${formatDimension(clearance.side)} (${formatCentimeters(clearance.side / 2, 2)} cm por lado)`,
          `Folga acima: ${formatDimension(clearance.height)}`,
        ]
      : ["Medidas informadas diretamente como tamanho final da caixa."];
    const lidDetails = currentSpec.hasLid
      ? `Tampa: sim, cor ${COLORS[currentSpec.lidColor]}${currentSpec.lidText.trim() ? `, nome em relevo: ${currentSpec.lidText.trim()}` : ""}`
      : "Tampa: não";
    const complement = contact.complement ? `\nComplemento: ${contact.complement}` : "";

    return [
      "Olá! Quero solicitar um organizador sob medida e combinar a entrega.",
      "",
      "DADOS PARA ENTREGA",
      `Nome: ${contact.name}`,
      `CEP: ${contact.postalCode}`,
      `Endereço: ${contact.address}${complement}`,
      `Cidade/UF: ${contact.city}/${contact.state.toUpperCase()}`,
      "",
      "CONFIGURAÇÃO DA PEÇA",
      `Caixa: ${formatDimension(currentSpec.widthMm)} × ${formatDimension(currentSpec.depthMm)} × ${formatDimension(currentSpec.heightMm)}`,
      ...measureLines,
      `Padrão: ${LAYOUT_PRESETS[currentSpec.layoutPreset].label}`,
      `Divisórias: ${currentSpec.dividerRows} faixas × ${currentSpec.dividerCols} colunas`,
      `Largura das colunas: ${currentSpec.columnWidthsMm.map(formatCentimeters).join(" / ")} cm`,
      `Profundidade das faixas: ${currentSpec.rowDepthsMm.map(formatCentimeters).join(" / ")} cm`,
      `Corpo: ${COLORS[currentSpec.bodyColor]}`,
      lidDetails,
      `Recorte frontal: ${currentSpec.hasFingerNotch ? "sim" : "não"}`,
      `Estimativa preliminar: ${currency.format(estimate.lowBrl)} a ${currency.format(estimate.highBrl)} (a confirmar na conversa)`,
      "",
      "Por favor, confirme valor final, frete e prazo de produção.",
    ].join("\n");
  }

  function showError(message) {
    formError.textContent = message;
    formError.hidden = false;
  }

  function clearError() {
    formError.textContent = "";
    formError.hidden = true;
  }

  function getClearance() {
    const side = parseCentimeters(sideClearanceInput.value);
    const height = parseCentimeters(heightClearanceInput.value);
    if (side === null || height === null || side < 0 || side > 20 || height < 0 || height > 20) {
      return null;
    }
    return { side, height };
  }

  function syncDimensionFields() {
    const labelsByMode = mode === "box"
      ? ["Largura da caixa", "Profundidade da caixa", "Altura da caixa"]
      : ["Largura interna útil", "Profundidade interna útil", "Altura interna útil"];
    const values = mode === "box" ? boxDimensions : spaceDimensions;
    const minimums = mode === "box"
      ? { width: 60, depth: 60, height: 15 }
      : { width: 60 + clearance.side, depth: 60 + clearance.side, height: 15 + clearance.height };
    const maximums = mode === "box"
      ? { width: 600, depth: 600, height: 250 }
      : { width: 600 + clearance.side, depth: 600 + clearance.side, height: 250 + clearance.height };

    for (const [index, key] of ["width", "depth", "height"].entries()) {
      labels[key].textContent = labelsByMode[index];
      dimensionInputs[key].min = (minimums[key] / 10).toFixed(1);
      dimensionInputs[key].max = (maximums[key] / 10).toFixed(1);
      dimensionInputs[key].value = (values[key] / 10).toFixed(1);
    }
  }

  function buildCurrentSpec(candidateDimensions) {
    return {
      ...initialSpec,
      ...candidateDimensions,
      columnWidthsMm: distribute(candidateDimensions.widthMm, initialSpec.columnWidthsMm),
      rowDepthsMm: distribute(candidateDimensions.depthMm, initialSpec.rowDepthsMm),
    };
  }

  function updateSummary() {
    dimensionsLabel.textContent = [
      formatCentimeters(currentSpec.widthMm),
      formatCentimeters(currentSpec.depthMm),
      formatCentimeters(currentSpec.heightMm),
    ].join(" × ") + " cm";
    renderer.setSpec(currentSpec);
    lidToggle.hidden = !currentSpec.hasLid;
    lidToggle.textContent = lidOpen ? "Fechar tampa" : "Abrir tampa";
    lidToggle.setAttribute("aria-pressed", String(lidOpen));
    const estimate = estimatePrice(currentSpec);
    priceOutput.textContent = `${currency.format(estimate.lowBrl)}–${currency.format(estimate.highBrl)}`;
    priceDetails.textContent =
      `Consumo estimado: ${Math.round(estimate.grams)} g · impressão: ${estimate.printHours.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} h.`;

    const rows = [
      ["Padrão", LAYOUT_PRESETS[currentSpec.layoutPreset].label],
      ["Compartimentos", `${currentSpec.dividerRows} × ${currentSpec.dividerCols}`],
      ["Corpo", COLORS[currentSpec.bodyColor]],
      ["Tampa", currentSpec.hasLid
        ? `${COLORS[currentSpec.lidColor]}${currentSpec.lidText.trim() ? ` · nome “${currentSpec.lidText.trim()}” em relevo` : ""}`
        : "sem tampa"],
    ];

    if (mode === "space") {
      rows.unshift(
        ["Espaço interno informado", `${formatDimension(spaceDimensions.width)} × ${formatDimension(spaceDimensions.depth)} × ${formatDimension(spaceDimensions.height)}`],
        ["Folga lateral total", `${formatCentimeters(clearance.side)} cm (${formatCentimeters(clearance.side / 2, 2)} cm por lado)`],
        ["Folga acima da caixa", `${formatDimension(clearance.height)}`],
      );
    } else {
      rows.unshift(["Medida informada", "tamanho final da caixa; sem desconto de folga"]);
    }

    calculationSummary.replaceChildren();
    for (const [term, description] of rows) {
      const dt = document.createElement("dt");
      const dd = document.createElement("dd");
      dt.textContent = term;
      dd.textContent = description;
      calculationSummary.append(dt, dd);
    }
  }

  function updateFromInputs() {
    const tolerance = getClearance();
    const inputDimensions = {
      width: parseCentimeters(dimensionInputs.width.value),
      depth: parseCentimeters(dimensionInputs.depth.value),
      height: parseCentimeters(dimensionInputs.height.value),
    };

    if (!tolerance) {
      showError("Informe folgas entre 0 e 2 cm, em passos de 0,1 cm.");
      return false;
    }
    if (Object.values(inputDimensions).some((value) => value === null)) {
      showError("Informe as três medidas em centímetros, usando passos de 0,1 cm.");
      return false;
    }

    clearance = tolerance;
    if (mode === "box") {
      boxDimensions = inputDimensions;
      spaceDimensions = {
        width: boxDimensions.width + clearance.side,
        depth: boxDimensions.depth + clearance.side,
        height: boxDimensions.height + clearance.height,
      };
    } else {
      spaceDimensions = inputDimensions;
      boxDimensions = {
        width: spaceDimensions.width - clearance.side,
        depth: spaceDimensions.depth - clearance.side,
        height: spaceDimensions.height - clearance.height,
      };
    }

    const candidate = buildCurrentSpec({
      widthMm: boxDimensions.width,
      depthMm: boxDimensions.depth,
      heightMm: boxDimensions.height,
    });
    const result = validateBoxSpec(candidate);
    if (!result.valid) {
      showError(result.errors[0]);
      return false;
    }

    currentSpec = result.spec;
    clearError();
    updateSummary();
    return true;
  }

  function switchMode(nextMode) {
    if (nextMode === mode) return;
    const priorMode = mode;
    const enteredValues = {
      width: parseCentimeters(dimensionInputs.width.value),
      depth: parseCentimeters(dimensionInputs.depth.value),
      height: parseCentimeters(dimensionInputs.height.value),
    };
    if (Object.values(enteredValues).every((value) => value !== null)) {
      const tolerance = getClearance();
      if (tolerance) {
        clearance = tolerance;
        if (priorMode === "box") {
          boxDimensions = enteredValues;
          spaceDimensions = {
            width: boxDimensions.width + clearance.side,
            depth: boxDimensions.depth + clearance.side,
            height: boxDimensions.height + clearance.height,
          };
        } else {
          spaceDimensions = enteredValues;
          boxDimensions = {
            width: spaceDimensions.width - clearance.side,
            depth: spaceDimensions.depth - clearance.side,
            height: spaceDimensions.height - clearance.height,
          };
        }
      }
    }

    mode = nextMode;
    document.querySelector("#tolerance-fields").hidden = mode !== "space";
    syncDimensionFields();
    updateFromInputs();
    resultPanel.hidden = true;
    reviewCheckbox.checked = false;
  }

  syncDimensionFields();
  updateSummary();

  form.querySelectorAll('input[name="measureMode"]').forEach((input) => {
    input.addEventListener("change", () => switchMode(input.value));
  });

  form.addEventListener("input", (event) => {
    if (event.target === reviewCheckbox) {
      if (!reviewCheckbox.checked) resultPanel.hidden = true;
      return;
    }
    updateFromInputs();
    resultPanel.hidden = true;
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!updateFromInputs()) return;
    if (!reviewCheckbox.checked) {
      showError("Marque a confirmação depois de revisar as medidas informadas.");
      reviewCheckbox.focus();
      return;
    }

    resultDetail.textContent = `Caixa ${formatCentimeters(currentSpec.widthMm)} × ${formatCentimeters(currentSpec.depthMm)} × ${formatCentimeters(currentSpec.heightMm)} cm. ${mode === "space" ? `Espaço informado ${formatCentimeters(spaceDimensions.width)} × ${formatCentimeters(spaceDimensions.depth)} × ${formatCentimeters(spaceDimensions.height)} cm, com as folgas exibidas acima.` : "Medida informada diretamente como tamanho final da peça."}`;
    resultPanel.hidden = false;
    clearError();
    resultPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });

  const rendererActions = [
    ["#renderer-rotate-left", () => renderer.rotate(-0.18)],
    ["#renderer-rotate-right", () => renderer.rotate(0.18)],
    ["#renderer-tilt-up", () => renderer.tilt(-0.1)],
    ["#renderer-tilt-down", () => renderer.tilt(0.1)],
    ["#renderer-zoom-in", () => renderer.zoomIn()],
    ["#renderer-zoom-out", () => renderer.zoomOut()],
    ["#renderer-reset", () => renderer.reset()],
  ];
  for (const [selector, action] of rendererActions) {
    document.querySelector(selector).addEventListener("click", action);
  }
  lidToggle.addEventListener("click", () => {
    lidOpen = renderer.toggleLid();
    lidToggle.textContent = lidOpen ? "Fechar tampa" : "Abrir tampa";
    lidToggle.setAttribute("aria-pressed", String(lidOpen));
  });

  deliveryForm.addEventListener("input", () => {
    whatsappError.textContent = "";
    whatsappError.hidden = true;
  });
  deliveryForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const values = new FormData(deliveryForm);
    const message = buildWhatsAppMessage({
      name: values.get("name").trim(),
      postalCode: values.get("postalCode").trim(),
      address: values.get("address").trim(),
      complement: values.get("complement").trim(),
      city: values.get("city").trim(),
      state: values.get("state").trim(),
    });
    const whatsappUrl = getWhatsAppUrl(message);
    if (!whatsappUrl) {
      whatsappError.textContent =
        "O WhatsApp da loja ainda não está configurado. Informe o número com DDI e DDD em js/config.js para ativar este envio.";
      whatsappError.hidden = false;
      whatsappError.focus();
      return;
    }

    window.location.assign(whatsappUrl);
  });

  document.querySelector("#print-summary").addEventListener("click", () => window.print());
}

const year = document.querySelector("#current-year");
if (year) year.textContent = String(new Date().getFullYear());
