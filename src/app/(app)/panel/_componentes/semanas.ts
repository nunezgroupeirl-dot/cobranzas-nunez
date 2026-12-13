const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];

/** "2026-10-26" → "26 oct" (el lunes que abre la semana). */
export const etiquetaSemana = (lunes: string) => {
  const [, m, d] = lunes.split("-").map(Number);
  return `${d} ${MESES[m - 1]}`;
};

/** "2026-12-07" → "7 al 13 dic"; "2026-11-30" → "30 nov al 6 dic" (de lunes a domingo). */
export const rangoSemana = (lunes: string) => {
  const [a, m, d] = lunes.split("-").map(Number);
  const fin = new Date(Date.UTC(a, m - 1, d + 6));
  const mesFin = fin.getUTCMonth();
  const inicio = mesFin === m - 1 ? `${d}` : `${d} ${MESES[m - 1]}`;
  return `${inicio} al ${fin.getUTCDate()} ${MESES[mesFin]}`;
};
