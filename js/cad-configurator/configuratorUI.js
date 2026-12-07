import { BOX_SPEC_DEFAULTS, validateBoxSpec } from "./boxSpec.js";
import { distribute, resizeSizes } from "./layoutUtils.js";
import { LAYOUT_PRESETS } from "./layoutPresets.js";

const RANGE_FIELDS = ["widthCm", "depthCm", "heightCm"];
const SIZE_AXES = {
  columns: { field: "columnWidthsMm", dimensionField: "widthMm" },
  rows: { field: "rowDepthsMm", dimensionField: "depthMm" },
};

function formatCentimeters(sizeMm) {
  return Number((sizeMm / 10).toFixed(1)).toLocaleString("pt-BR");
}

function getSpecFromForm(form, layout) {
  const values = new FormData(form);
  return {
    widthMm: Number(values.get("widthCm")) * 10,
    depthMm: Number(values.get("depthCm")) * 10,
    heightMm: Number(values.get("heightCm")) * 10,
    wallThicknessMm: BOX_SPEC_DEFAULTS.wallThicknessMm,
    cornerRadiusMm: BOX_SPEC_DEFAULTS.cornerRadiusMm,
    dividerRows: Number(values.get("dividerRows")),
    dividerCols: Number(values.get("dividerCols")),
    hasFingerNotch: values.get("hasFingerNotch") === "on",
    hasLid: values.get("hasLid") === "on",
    lidText: form.elements.namedItem("lidText").value,
    bodyColor: values.get("bodyColor") || "white",
    lidColor: form.elements.namedItem("lidColor").value,
    layoutPreset: values.get("layoutPreset"),
    columnWidthsMm: [...layout.columnWidthsMm],
    rowDepthsMm: [...layout.rowDepthsMm],
  };
}

function drawBoxDiagram(boxGroup, spec, selectedCell) {
  const maxWidth = 340;
  const maxDepth = 180;
  const scale = Math.min(maxWidth / spec.widthMm, maxDepth / spec.depthMm);
  const width = spec.widthMm * scale;
  const depth = spec.depthMm * scale;
  const x = 220 - width / 2;
  const y = 116 - depth / 2;
  const radius = Math.min(9, width / 10, depth / 10);
  const paths = [
    `<rect class="diagram-outline" x="${x}" y="${y}" width="${width}" height="${depth}" rx="${radius}"/>`,
  ];
  const columnBoundaries = [x];
  const rowBoundaries = [y];
  let accumulated = 0;

  for (const columnWidth of spec.columnWidthsMm) {
    accumulated += columnWidth;
    columnBoundaries.push(x + (width * accumulated) / spec.widthMm);
  }

  accumulated = 0;
  for (const rowDepth of spec.rowDepthsMm) {
    accumulated += rowDepth;
    rowBoundaries.push(y + (depth * accumulated) / spec.depthMm);
  }

  for (let index = 1; index < columnBoundaries.length - 1; index += 1) {
    paths.push(`<line class="diagram-divider" x1="${columnBoundaries[index]}" y1="${y + 3}" x2="${columnBoundaries[index]}" y2="${y + depth - 3}"/>`);
  }
  for (let index = 1; index < rowBoundaries.length - 1; index += 1) {
    paths.push(`<line class="diagram-divider" x1="${x + 3}" y1="${rowBoundaries[index]}" x2="${x + width - 3}" y2="${rowBoundaries[index]}"/>`);
  }

  for (let row = 0; row < spec.dividerRows; row += 1) {
    for (let column = 0; column < spec.dividerCols; column += 1) {
      const selected = selectedCell.row === row && selectedCell.column === column;
      const cellWidth = formatCentimeters(spec.columnWidthsMm[column]);
      const cellDepth = formatCentimeters(spec.rowDepthsMm[row]);
      paths.push(`<rect class="diagram-cell${selected ? " is-selected" : ""}" x="${columnBoundaries[column] + 1}" y="${rowBoundaries[row] + 1}" width="${columnBoundaries[column + 1] - columnBoundaries[column] - 2}" height="${rowBoundaries[row + 1] - rowBoundaries[row] - 2}" rx="3" data-cell-row="${row}" data-cell-column="${column}" role="button" tabindex="0" aria-label="Divisão ${row + 1}, coluna ${column + 1}; ${cellWidth} por ${cellDepth} centímetros. Selecione para editar."/>`);
    }
  }

  if (spec.hasFingerNotch) {
    const notchWidth = Math.min(34, width / spec.dividerCols / 2);
    const notchX = x + width / 2 - notchWidth / 2;
    paths.push(`<path class="diagram-notch" d="M ${notchX} ${y + depth} Q ${notchX + notchWidth / 2} ${y + depth - 11} ${notchX + notchWidth} ${y + depth}"/>`);
  }

  boxGroup.innerHTML = paths.join("");
}

export function initConfigurator() {
  const form = document.querySelector("#box-config-form");
  const boxGroup2D = document.querySelector("#diagram-box-2d");
  if (!(form instanceof HTMLFormElement) || !(boxGroup2D instanceof SVGGElement)) {
    return;
  }

  const errorElement = document.querySelector("#form-error");
  const summaryElement = document.querySelector("#spec-summary");
  const detailElement = document.querySelector("#spec-detail");
  const widthLabel = document.querySelector("#diagram-width");
  const depthLabel = document.querySelector("#diagram-depth");
  const selectedCompartmentName = document.querySelector("#selected-compartment-name");
  const selectedWidthRange = document.querySelector("#selected-width-range");
  const selectedDepthRange = document.querySelector("#selected-depth-range");
  const selectedWidthInput = document.querySelector("#selected-width-cm");
  const selectedDepthInput = document.querySelector("#selected-depth-cm");
  const selectedCompartmentEditor = document.querySelector("#selected-compartment-editor");
  const layoutSizeSummary = document.querySelector("#layout-size-summary");
  const demoStatus = document.querySelector("#layout-demo-status");
  const demoButton = document.querySelector("#show-layout-demo");
  const lidOptions = document.querySelector("#lid-options");
  const lidColorInput = form.elements.namedItem("lidColor");
  const lidTextInput = form.elements.namedItem("lidText");
  const presetSelect = form.elements.namedItem("layoutPreset");
  if (!(selectedWidthRange instanceof HTMLInputElement) || !(selectedDepthRange instanceof HTMLInputElement)) {
    throw new Error("Os controles deslizantes das divisões não foram encontrados.");
  }
  const selectedCell = { row: 0, column: 0 };
  const layout = {
    columnWidthsMm: [...BOX_SPEC_DEFAULTS.columnWidthsMm],
    rowDepthsMm: [...BOX_SPEC_DEFAULTS.rowDepthsMm],
  };
  const previousDimensions = {
    widthMm: BOX_SPEC_DEFAULTS.widthMm,
    depthMm: BOX_SPEC_DEFAULTS.depthMm,
  };
  let columnNames = [];
  let demoTimeout;

  function showError(message) {
    errorElement.textContent = message;
    errorElement.hidden = false;
  }

  let configurationLoadError = "";
  const serializedSpec = new URLSearchParams(window.location.search).get("spec");
  if (serializedSpec) {
    try {
      const { valid, errors, spec } = validateBoxSpec(JSON.parse(serializedSpec));
      if (!valid) {
        configurationLoadError = `Não foi possível restaurar as medidas: ${errors[0]}`;
      } else {
        form.elements.namedItem("widthCm").value = (spec.widthMm / 10).toFixed(1);
        form.elements.namedItem("depthCm").value = (spec.depthMm / 10).toFixed(1);
        form.elements.namedItem("heightCm").value = (spec.heightMm / 10).toFixed(1);
        form.elements.namedItem("dividerRows").value = String(spec.dividerRows);
        form.elements.namedItem("dividerCols").value = String(spec.dividerCols);
        form.elements.namedItem("hasFingerNotch").checked = spec.hasFingerNotch;
        form.elements.namedItem("hasLid").checked = spec.hasLid;
        form.elements.namedItem("lidText").value = spec.lidText;
        form.elements.namedItem("bodyColor").value = spec.bodyColor;
        form.elements.namedItem("lidColor").value = spec.lidColor;
        presetSelect.value = spec.layoutPreset;
        layout.columnWidthsMm = [...spec.columnWidthsMm];
        layout.rowDepthsMm = [...spec.rowDepthsMm];
        previousDimensions.widthMm = spec.widthMm;
        previousDimensions.depthMm = spec.depthMm;
        columnNames = LAYOUT_PRESETS[spec.layoutPreset].columnNames || [];
      }
    } catch {
      configurationLoadError = "Não foi possível ler a configuração anterior. Confira as medidas novamente.";
    }
  }

  function renderSelectedCompartment() {
    const columnWidth = layout.columnWidthsMm[selectedCell.column];
    const rowDepth = layout.rowDepthsMm[selectedCell.row];
    const totalWidth = previousDimensions.widthMm;
    const totalDepth = previousDimensions.depthMm;
    const selectedColumnName = columnNames[selectedCell.column];
    selectedCompartmentName.textContent = selectedColumnName
      ? `${selectedColumnName} · Divisão ${selectedCell.row + 1}`
      : `Divisão ${selectedCell.row + 1} · Coluna ${selectedCell.column + 1}`;
    selectedWidthInput.value = (columnWidth / 10).toFixed(1);
    selectedWidthRange.value = selectedWidthInput.value;
    selectedWidthInput.max = selectedWidthRange.max =
      ((totalWidth - (layout.columnWidthsMm.length - 1)) / 10).toFixed(1);
    selectedWidthInput.disabled = selectedWidthRange.disabled = layout.columnWidthsMm.length === 1;
    selectedDepthInput.value = (rowDepth / 10).toFixed(1);
    selectedDepthRange.value = selectedDepthInput.value;
    selectedDepthInput.max = selectedDepthRange.max =
      ((totalDepth - (layout.rowDepthsMm.length - 1)) / 10).toFixed(1);
    selectedDepthInput.disabled = selectedDepthRange.disabled = layout.rowDepthsMm.length === 1;
    layoutSizeSummary.textContent =
      `Colunas: ${layout.columnWidthsMm.map(formatCentimeters).join(" / ")} cm · Faixas: ${layout.rowDepthsMm.map(formatCentimeters).join(" / ")} cm`;
  }

  function rescaleDimension(field, value) {
    const dimensionField = field === "widthCm" ? "widthMm" : "depthMm";
    const axis = field === "widthCm" ? "columns" : "rows";
    const settings = SIZE_AXES[axis];
    const valueMm = Number((value * 10).toFixed(6));
    layout[settings.field] = distribute(valueMm, layout[settings.field]);
    previousDimensions[dimensionField] = valueMm;
    renderSelectedCompartment();
  }

  function updateCompartmentSize(axis, valueCm) {
    const settings = SIZE_AXES[axis];
    const sizes = layout[settings.field];
    const index = axis === "columns" ? selectedCell.column : selectedCell.row;
    const total = previousDimensions[settings.dimensionField];
    const value = Number(valueCm) * 10;

    if (
      !Number.isInteger(value) ||
      value < 1 ||
      value > total - (sizes.length - 1) ||
      (sizes.length === 1 && value !== total)
    ) {
      renderSelectedCompartment();
      showError(`Esse tamanho precisa deixar espaço para as outras divisões. O máximo é ${formatCentimeters(total - (sizes.length - 1))} cm.`);
      return;
    }

    const remainingIndexes = sizes.map((_, sizeIndex) => sizeIndex).filter((sizeIndex) => sizeIndex !== index);
    const otherSizes = distribute(
      total - value,
      remainingIndexes.map((sizeIndex) => sizes[sizeIndex]),
    );
    layout[settings.field] = [...sizes];
    layout[settings.field][index] = value;
    remainingIndexes.forEach((sizeIndex, otherIndex) => {
      layout[settings.field][sizeIndex] = otherSizes[otherIndex];
    });
    renderSelectedCompartment();
    render();
  }

  function changeCompartmentCount(axis, value) {
    const settings = SIZE_AXES[axis];
    const count = Number(value);
    if (!Number.isInteger(count) || count < 1 || count > 8) {
      render();
      return;
    }

    layout[settings.field] = resizeSizes(
      layout[settings.field],
      count,
      previousDimensions[settings.dimensionField],
    );
    if (axis === "columns") selectedCell.column = Math.min(selectedCell.column, count - 1);
    else selectedCell.row = Math.min(selectedCell.row, count - 1);
    presetSelect.value = "custom";
    columnNames = [];
    renderSelectedCompartment();
    render();
  }

  function applyPreset(presetId) {
    const preset = LAYOUT_PRESETS[presetId];
    if (!preset) {
      showError("Selecione um padrão de divisórias válido.");
      return;
    }

    const width = previousDimensions.widthMm;
    const depth = previousDimensions.depthMm;
    layout.columnWidthsMm = distribute(width, preset.columns);
    layout.rowDepthsMm = distribute(depth, preset.rows);
    form.elements.namedItem("dividerCols").value = String(preset.columns.length);
    form.elements.namedItem("dividerRows").value = String(preset.rows.length);
    columnNames = preset.columnNames || [];
    selectedCell.row = 0;
    selectedCell.column = 0;
    renderSelectedCompartment();
    render();
  }

  function stopDemo() {
    window.clearTimeout(demoTimeout);
    document.querySelectorAll(".is-demo-target").forEach((element) => {
      element.classList.remove("is-demo-target");
    });
  }

  function selectCell(cell) {
    stopDemo();
    selectedCell.row = Number(cell.dataset.cellRow);
    selectedCell.column = Number(cell.dataset.cellColumn);
    demoStatus.textContent = `Divisão ${selectedCell.row + 1}, coluna ${selectedCell.column + 1} selecionada. Ajuste abaixo em centímetros.`;
    render();
  }

  function runLayoutDemo() {
    stopDemo();
    selectedCell.row = 0;
    selectedCell.column = 0;
    render();
    demoStatus.textContent = "1 de 2 · Selecione a divisão destacada na planta 2D.";
    boxGroup2D.querySelector('[data-cell-row="0"][data-cell-column="0"]')?.classList.add("is-demo-target");
    demoTimeout = window.setTimeout(() => {
      boxGroup2D.querySelectorAll(".is-demo-target").forEach((element) => {
        element.classList.remove("is-demo-target");
      });
      selectedCompartmentEditor.classList.add("is-demo-target");
      demoStatus.textContent = "2 de 2 · Ajuste a largura da coluna e a profundidade da faixa; a planta atualiza na hora.";
      demoTimeout = window.setTimeout(() => {
        selectedCompartmentEditor.classList.remove("is-demo-target");
        demoStatus.textContent = "Demonstração concluída. Selecione qualquer espaço para personalizar.";
      }, 1900);
    }, 1500);
  }

  for (const field of RANGE_FIELDS) {
    const numberInput = form.elements.namedItem(field);
    const rangeInput = document.querySelector(`#${field.replace("Cm", "")}-range`);
    if (!(numberInput instanceof HTMLInputElement) || !(rangeInput instanceof HTMLInputElement)) {
      throw new Error(`Campo de medida "${field}" não possui seu controle deslizante.`);
    }

    rangeInput.value = numberInput.value;
    if (field === "widthCm" || field === "depthCm") {
      numberInput.addEventListener("input", () => {
        const value = Number(numberInput.value);
        rangeInput.value = numberInput.value;
        if (Number.isFinite(value) && value >= 6 && value <= 60 && Number.isInteger(Number((value * 10).toFixed(6)))) {
          rescaleDimension(field, value);
        }
        render();
      });
      rangeInput.addEventListener("input", () => {
        numberInput.value = rangeInput.value;
        rescaleDimension(field, Number(rangeInput.value));
        render();
      });
    } else {
      rangeInput.addEventListener("input", () => {
        numberInput.value = rangeInput.value;
        render();
      });
      numberInput.addEventListener("input", render);
    }
  }

  selectedWidthRange.addEventListener("input", () => {
    selectedWidthInput.value = selectedWidthRange.value;
    updateCompartmentSize("columns", selectedWidthRange.value);
  });
  selectedDepthRange.addEventListener("input", () => {
    selectedDepthInput.value = selectedDepthRange.value;
    updateCompartmentSize("rows", selectedDepthRange.value);
  });

  form.addEventListener("input", (event) => {
    if (
      event.target instanceof HTMLInputElement &&
      (event.target.id === "dividerRows" ||
        event.target.id === "dividerCols" ||
        event.target.id === "selected-width-cm" ||
        event.target.id === "selected-depth-cm" ||
        event.target.id === "widthCm" ||
        event.target.id === "depthCm" ||
        event.target.id.endsWith("-range"))
    ) {
      return;
    }
    if (event.target instanceof HTMLSelectElement) return;
    render();
  });

  form.addEventListener("change", (event) => {
    const target = event.target;
    if (target instanceof HTMLSelectElement && target === presetSelect) {
      applyPreset(target.value);
      return;
    }
    if (target instanceof HTMLInputElement && target.id === "dividerCols") {
      changeCompartmentCount("columns", target.value);
      return;
    }
    if (target instanceof HTMLInputElement && target.id === "dividerRows") {
      changeCompartmentCount("rows", target.value);
      return;
    }
    if (target instanceof HTMLInputElement && target.id === "selected-width-cm") {
      updateCompartmentSize("columns", target.value);
      return;
    }
    if (target instanceof HTMLInputElement && target.id === "selected-depth-cm") {
      updateCompartmentSize("rows", target.value);
      return;
    }
    render();
  });

  boxGroup2D.addEventListener("click", (event) => {
    const cell = event.target.closest("[data-cell-row]");
    if (cell) selectCell(cell);
  });
  boxGroup2D.addEventListener("keydown", (event) => {
    if (!["Enter", " "].includes(event.key)) return;
    const cell = event.target.closest("[data-cell-row]");
    if (!cell) return;
    event.preventDefault();
    selectCell(cell);
  });
  demoButton.addEventListener("click", runLayoutDemo);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const { valid, errors, spec } = validateBoxSpec(getSpecFromForm(form, layout));
    if (!valid) {
      showError(errors[0]);
      return;
    }
    const params = new URLSearchParams({ spec: JSON.stringify(spec) });
    window.location.href = `./confirmar.html?${params}`;
  });

  function render() {
    const { valid, errors, spec } = validateBoxSpec(getSpecFromForm(form, layout));
    if (!valid) {
      showError(errors[0]);
      return;
    }

    errorElement.textContent = "";
    errorElement.hidden = true;
    lidOptions.hidden = !spec.hasLid;
    lidColorInput.disabled = !spec.hasLid;
    lidTextInput.disabled = !spec.hasLid;
    renderSelectedCompartment();
    drawBoxDiagram(boxGroup2D, spec, selectedCell);
    summaryElement.textContent = `${formatCentimeters(spec.widthMm)} × ${formatCentimeters(spec.depthMm)} × ${formatCentimeters(spec.heightMm)} cm`;
    const compartments = spec.dividerRows * spec.dividerCols;
    const colors = { black: "preto", white: "branco", transparent: "transparente" };
    const lidDetail = spec.hasLid ? ` · tampa ${colors[spec.lidColor]}${spec.lidText.trim() ? ` com “${spec.lidText.trim()}” em relevo` : ""}` : "";
    detailElement.textContent = `${LAYOUT_PRESETS[spec.layoutPreset].label} · ${compartments} espaços · ${spec.dividerRows} ${spec.dividerRows === 1 ? "faixa" : "faixas"} × ${spec.dividerCols} ${spec.dividerCols === 1 ? "coluna" : "colunas"} · corpo ${colors[spec.bodyColor]}${lidDetail}`;
    widthLabel.textContent = `${formatCentimeters(spec.widthMm)} cm`;
    depthLabel.textContent = `${formatCentimeters(spec.depthMm)} cm`;
  }

  renderSelectedCompartment();
  lidOptions.hidden = true;
  lidColorInput.disabled = true;
  lidTextInput.disabled = true;
  render();
  if (configurationLoadError) showError(configurationLoadError);
}
