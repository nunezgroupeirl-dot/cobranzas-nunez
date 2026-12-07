"use client";
import { useMemo, useState } from "react";
import { filtrarPorEmpresa, useEmpresa } from "@/components/layout/empresa";
import { EtiquetaSemaforo, OtrasPlacas, TituloPagina, Placa, textoDocumento } from "@/components/ui";
import type { EstadoCliente } from "@/types/database";
import { claveBusqueda, coincide, normalizar } from "../../clientes/_componentes/buscar";

/** Cómo se llama cada contrato de un cliente con varios: "Vehículo 1", "Vehículo 2", "Préstamo"… */
export interface InfoVehiculo {
  /** orden en que se registró entre todos sus contratos activos */
  numero: number;
  /** cuántos contratos activos tiene el cliente */
  total: number;
  /** "Vehículo 1" o "Préstamo" ("Préstamo 1, 2…" si tiene varios) */
  titulo: string;
  prestamo: boolean;
  /** tipo y marca del vehículo ("Mototaxi TVS"); vacío en un préstamo */
  descripcion: string;
}

/** Paso 1 de Registrar pago: buscar al cliente por nombre, DNI o placa. */
export function BuscarContrato({
  estados,
  vehiculos,
  esAdmin,
  alElegir,
}: {
  estados: EstadoCliente[];
  /** con varios contratos: "Vehículo 1, 2…" o "Préstamo" y su tipo/marca, para no confundirlos */
  vehiculos?: Map<string, InfoVehiculo>;
  /** el cobrador ve solo nombre, empresa y vehículo (sin DNI ni semáforo) */
  esAdmin: boolean;
  alElegir: (contratoId: string) => void;
}) {
  const empresa = useEmpresa();
  const [busca, setBusca] = useState("");

  // Texto de búsqueda de cada cliente, normalizado una sola vez (no en cada tecla)
  const indice = useMemo(
    () => filtrarPorEmpresa(estados, empresa).map((e) => ({ estado: e, clave: claveBusqueda(e.cliente, e.dni, e.placa, e.otras_placas) })),
    [estados, empresa],
  );
  const coincidencias = useMemo(() => {
    const q = normalizar(busca);
    if (!q) return [];
    const encontrados: EstadoCliente[] = [];
    for (const { estado, clave } of indice) {
      if (coincide(clave, q)) encontrados.push(estado);
      if (encontrados.length === 8) break;
    }
    return encontrados;
  }, [busca, indice]);

  return (
    <>
      <TituloPagina titulo="Registrar pago" sub="Busca al cliente por nombre, DNI o placa." />
      <input
        type="search"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="Nombre, DNI o placa"
        aria-label="Buscar cliente"
        className="mb-3 min-h-14 w-full rounded-2xl border border-borde bg-superficie px-5 text-lg focus:border-marca focus:ring-3 focus:ring-marca/20 focus:outline-none"
      />
      <ul className="flex flex-col gap-2">
        {coincidencias.map((e) => (
          <li key={e.contrato_id}>
            <button
              type="button"
              onClick={() => alElegir(e.contrato_id)}
              className="flex min-h-16 w-full items-center justify-between gap-3 rounded-2xl border border-borde bg-superficie px-4 text-left hover:border-marca"
            >
              <span>
                <span className="block font-bold">{e.cliente}</span>
                <span className="text-sm text-tenue">
                  {esAdmin && (vehiculos?.get(e.contrato_id)?.total ?? 1) > 1 && (
                    <b className="text-marca">
                      {vehiculos?.get(e.contrato_id)?.titulo}
                      {vehiculos?.get(e.contrato_id)?.descripcion ? ` (${vehiculos.get(e.contrato_id)?.descripcion})` : ""} ·{" "}
                    </b>
                  )}
                  {e.tipo === "prestamo" ? (
                    <b className="text-marca-oscura">PRÉSTAMO</b>
                  ) : (
                    <>
                      <Placa placa={e.placa} tramite={!e.placa} tamano="chico" /> <OtrasPlacas placas={e.otras_placas} />
                    </>
                  )}{" "}
                  · {esAdmin ? textoDocumento(e.dni, e.tipo_doc) : e.empresa}
                </span>
              </span>
              {esAdmin && <EtiquetaSemaforo color={e.color} semanas={e.semanas_atraso} frecuencia={e.frecuencia} />}
            </button>
          </li>
        ))}
        {busca && coincidencias.length === 0 && <p className="p-4 text-center text-tenue">No se encontró ningún cliente con contrato activo.</p>}
      </ul>
    </>
  );
}
