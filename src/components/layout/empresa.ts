"use client";
import { useSearchParams } from "next/navigation";

/**
 * Filtro de empresa guardado en la URL como ?empresa=<id>.
 * Sin parámetro = Todas.
 */
export function useEmpresa(): string | null {
  return useSearchParams().get("empresa");
}

/** Arma un enlace conservando el ?empresa= actual */
export function useConEmpresa() {
  const empresa = useEmpresa();
  return (href: string) => {
    if (!empresa) return href;
    return `${href}${href.includes("?") ? "&" : "?"}empresa=${encodeURIComponent(empresa)}`;
  };
}

/** Valor especial del selector: muestra solo los préstamos de dinero (no una empresa). */
export const EMPRESA_PRESTAMOS = "prestamos";

/** Filtra una lista por la empresa elegida en la URL; con "prestamos" muestra solo los préstamos. */
export function filtrarPorEmpresa<T extends { empresa_id: string; tipo?: string | null }>(filas: T[], empresa: string | null): T[] {
  if (!empresa) return filas;
  if (empresa === EMPRESA_PRESTAMOS) return filas.filter((f) => f.tipo === "prestamo");
  return filas.filter((f) => f.empresa_id === empresa);
}
