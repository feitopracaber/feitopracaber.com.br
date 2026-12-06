import { validateBoxSpec } from "./boxSpec.js";

export function initViewport(container) {
  if (!(container instanceof Element)) {
    throw new TypeError("O viewport do configurador precisa ser um elemento HTML.");
  }

  return { container, spec: null };
}

// Mantém a interface pronta para um renderer CAD; por enquanto, guarda a especificação validada.
export function updateBoxGeometry(viewport, inputSpec) {
  if (!viewport || !(viewport.container instanceof Element)) {
    throw new TypeError("Inicialize um viewport antes de atualizar a geometria.");
  }

  const result = validateBoxSpec(inputSpec);
  if (!result.valid) {
    throw new RangeError(result.errors.join(" "));
  }

  viewport.spec = result.spec;
  return viewport.spec;
}

// A exportação só fica disponível quando um motor CAD estiver conectado.
export function exportStl() {
  throw new Error("A exportação STL estará disponível quando o motor CAD for implementado.");
}
