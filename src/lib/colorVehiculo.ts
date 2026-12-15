/**
 * Color del vehículo (motos.color), para mostrarlo junto a la placa: hay clientes con varias bajaj
 * y al mandar el pago solo dicen el color. Se escribe a mano ("ROJO", " azul ", "NEGRO Y ROJO",
 * "GRIS METALICO"), así que aquí se ordena para mostrarlo y se reconoce el tono de cada palabra.
 */

/** "NEGRO Y ROJO" → "Negro y rojo". Vacío si no tiene color. */
export function textoColor(color?: string | null): string {
  const t = (color ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  return t ? t[0].toUpperCase() + t.slice(1) : "";
}

// palabra (sin tildes) → tono del puntito. Se compara el comienzo de la palabra: "roj" vale para rojo, roja, rojizo.
const TONOS: [string[], string][] = [
  [["roj"], "#dc2626"],
  [["guind", "vino", "granate", "burde", "bordo"], "#7f1d1d"],
  [["azul"], "#1d4ed8"],
  [["celest"], "#38bdf8"],
  [["turques", "aguamarin"], "#14b8a6"],
  [["negr"], "#111111"],
  [["blanc", "perla"], "#ffffff"],
  [["amarill"], "#facc15"],
  [["verde"], "#16a34a"],
  [["gris", "plomo", "grafit"], "#6b7280"],
  [["plat"], "#c0c0c0"],
  [["naranj", "anaranj"], "#f97316"],
  [["morad", "lila", "violet", "purpur"], "#7c3aed"],
  [["marron", "cafe", "chocolat"], "#78350f"],
  [["dorad", "oro", "bronce"], "#ca8a04"],
  [["rosa", "fucsia"], "#ec4899"],
  [["beige", "crema", "hueso", "champa"], "#e7d9b8"],
];

/** Tonos reconocidos, en el orden en que se escribieron (máximo 4): "NEGRO Y ROJO" → negro, rojo. */
export function tonosColor(color?: string | null): string[] {
  const palabras = (color ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-zñ]+/)
    .filter((p) => p.length >= 3);
  const tonos: string[] = [];
  for (const p of palabras) {
    const tono = TONOS.find(([inicios]) => inicios.some((i) => p.startsWith(i)))?.[1];
    if (tono && !tonos.includes(tono)) tonos.push(tono);
  }
  return tonos.slice(0, 4);
}
