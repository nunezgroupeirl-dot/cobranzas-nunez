/** Quita tildes, guiones y espacios para que "1234ab" encuentre "1234-AB" y "rios" encuentre "Ríos". */
export const normalizar = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\s-]/g, "")
    .toLowerCase();

/**
 * Nombre de empresa comparable: sin tildes, puntos, espacios ni mayúsculas.
 * "NUÑEZ GROUP EIRL" = "Nuñez Group E.I.R.L.". Igual que public.clave_empresa() en la base.
 */
export const claveEmpresa = (t: string) => normalizar(t).replace(/[^a-z0-9]/g, "");

/**
 * Orden alfabético en español para nombres: sin importar mayúsculas ni tildes ("KELVIN" va con la K, "Álvaro" con la A),
 * la Ñ después de la N y los números en su orden ("2" antes que "10").
 */
const COTEJO = new Intl.Collator("es", { sensitivity: "base", numeric: true });
export const alfabetico = (a: string | null | undefined, b: string | null | undefined) => COTEJO.compare((a ?? "").trim(), (b ?? "").trim());

/** Une los campos buscables en un solo texto normalizado. Se calcula una vez por fila, no en cada tecla. */
export const claveBusqueda = (...partes: (string | null | undefined)[]) => partes.map((p) => normalizar(p ?? "")).join("|");

/**
 * Nombre del cliente tal como sale en buscadores y listas: con "(Elvis)" si le pertenece al señor Elvis
 * (primo del dueño; la mayoría son del señor Andrés y no llevan nada). Al buscar "elvis" aparecen todos los suyos.
 * En las listas que van por vehículo se pasa `deAndres`: un cliente de Elvis puede tener un vehículo que es del
 * señor Andrés, y ese sale "(Andrés)" (solo cuenta si el cliente es de Elvis).
 */
export const nombreConElvis = (nombre: string | null | undefined, deElvis?: boolean | null, deAndres?: boolean | null) =>
  `${nombre ?? ""}${deElvis ? (deAndres ? " (Andrés)" : " (Elvis)") : ""}`;

/** `true` si la consulta (ya normalizada) aparece en la clave. Consulta vacía = coincide todo. */
export const coincide = (clave: string, q: string) => !q || clave.indexOf(q) !== -1;

/** "Rosa Quispe Huamán" → "Rosa Q. H." (igual que consulta_publica en la base). */
export const nombreReservado = (nombres: string) =>
  nombres
    .trim()
    .split(/\s+/)
    .map((p, i) => (i === 0 ? p : `${p[0]}.`))
    .join(" ");
