import type { Frecuencia } from "@/types/database";
import { interesEnPorcentaje, type ComprobanteVenta } from "../../../clientes/_componentes/venta";

/** Términos de un préstamo de dinero (todo como texto, tal como se escribe en el formulario). */
export interface Prestamo {
  frecuencia: Frecuencia;
  cuota: string;
  nro_cuotas: string;
  fecha_inicio: string;
  precio: string;
  inicial: string;
  /** capital e interés (solo administradores). Encendido por defecto: en un préstamo el capital es lo prestado. */
  usar_capital: boolean;
  capital: string;
  interes: string;
  /** GPS en soles por mes ("" = sin GPS); normalmente un préstamo no lleva GPS */
  gps: string;
  /** cuotas que ya venía pagando antes del sistema (igual que en Registrar cliente); "" = ninguna */
  pagadas: string;
  /** un comprobante por cada cuota ya pagada (obligatorio si hay cuotas pagadas); la foto va aparte */
  comprobantes: ComprobanteVenta[];
}

export const prestamoVacio = (fecha1: string): Prestamo => ({
  frecuencia: "semanal",
  cuota: "",
  nro_cuotas: "",
  fecha_inicio: fecha1,
  precio: "",
  inicial: "",
  usar_capital: true,
  capital: "",
  interes: "",
  gps: "",
  pagadas: "",
  comprobantes: [],
});

/** Errores por campo del préstamo (vacío = todo bien). Los comprobantes se revisan aparte (necesitan sus fotos). */
export function validarPrestamo(v: Prestamo): Record<string, string> {
  const e: Record<string, string> = {};
  const nro = Number(v.nro_cuotas);
  if (!(Number(v.cuota) > 0)) e.cuota = "Escribe la cuota.";
  if (!Number.isInteger(nro) || nro < 1 || nro > 1000) e.nro_cuotas = "Entre 1 y 1000 cuotas.";
  if (!v.fecha_inicio) e.fecha_inicio = "Elige la fecha de la 1.ª cuota.";
  const pagadas = v.pagadas.trim() ? Number(v.pagadas) : 0;
  if (!Number.isInteger(pagadas) || pagadas < 0 || (nro > 0 && pagadas > nro)) e.pagadas = "No puede ser más que el número de cuotas.";
  if (!v.usar_capital) return e;
  if (!(Number(v.capital) > 0)) e.capital = "Escribe el capital prestado.";
  if (v.gps.trim() && !(Number(v.gps) >= 0)) e.gps = "Escribe un monto válido.";
  if (v.capital.trim() && !v.interes.trim()) e.interes = "Escribe el interés (puede ser 0).";
  else if (v.interes.trim() && interesEnPorcentaje(v.capital) && !(Number(v.interes) >= 0 && Number(v.interes) <= 500)) e.interes = "Entre 0 % y 500 %.";
  else if (v.interes.trim() && !(Number(v.interes) >= 0)) e.interes = "Escribe un monto válido.";
  return e;
}
