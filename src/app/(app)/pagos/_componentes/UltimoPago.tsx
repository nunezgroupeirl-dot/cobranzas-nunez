import { diaSemana, formatoFecha, hoyLima, sumarDias } from "@/components/ui";

/** Días entre dos fechas YYYY-MM-DD (sin zona horaria). */
function diasEntre(desde: string, hasta: string): number {
  return Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde.slice(0, 10)}T00:00:00Z`)) / 86_400_000);
}

/** ¿El último pago del cliente es de hoy? (fecha en que el cliente pagó, en Lima) */
export const pagoHoy = (ultimo: string | null | undefined, hoy = hoyLima()) => !!ultimo && ultimo.slice(0, 10) === hoy;

/**
 * La fecha del último pago en palabras: "hoy", "ayer" o "lunes 30/11/2026 (hace 7 días)".
 * Es el día en que el cliente pagó (el que se elige al registrar), no el día en que se registró.
 */
export function textoUltimoPago(ultimo: string | null | undefined, hoy = hoyLima()): string {
  if (!ultimo) return "sin pagos registrados";
  const f = ultimo.slice(0, 10);
  if (f === hoy) return "hoy";
  if (f === sumarDias(hoy, -1)) return "ayer";
  const dias = diasEntre(f, hoy);
  return `${diaSemana(f)} ${formatoFecha(f)}${dias > 1 ? ` (hace ${dias} días)` : ""}`;
}

/** "Último pago: hoy" (en verde si es de hoy), para que el cajero vea a quién ya le registró y a quién no. */
export function UltimoPago({ fecha, className = "" }: { fecha: string | null | undefined; className?: string }) {
  const hoy = pagoHoy(fecha);
  return (
    <span className={`text-sm ${className}`}>
      <span className="text-tenue">Último pago: </span>
      {hoy ? (
        <b className="rounded-full bg-verde-suave px-2 py-0.5 text-verde">✓ hoy</b>
      ) : (
        <b className={fecha ? "" : "text-tenue"}>{textoUltimoPago(fecha)}</b>
      )}
    </span>
  );
}
