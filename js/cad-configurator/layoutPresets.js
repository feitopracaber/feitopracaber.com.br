export const LAYOUT_PRESETS = Object.freeze({
  custom: {
    label: "Personalizado",
    columns: [1, 1, 1],
    rows: [1, 1],
  },
  kitchen: {
    label: "Utensílios de cozinha",
    columns: [22, 22, 22, 34],
    rows: [1],
    columnNames: ["Garfo", "Faca", "Colher", "Geral"],
  },
  jewelry: {
    label: "Joias e acessórios",
    columns: [18, 18, 18, 46],
    rows: [20, 26, 26, 28],
  },
  desk: {
    label: "Mesa e escritório",
    columns: [24, 24, 52],
    rows: [40, 60],
  },
});
