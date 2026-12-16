"use client";
import { useMemo, useState } from "react";
import { filtrarPorEmpresa, useEmpresa } from "@/components/layout/empresa";
import { EtiquetaSemaforo, OtrasPlacas, TituloPagina, Placa, textoDocumento } from "@/components/ui";
import { alfabetico, nombreConElvis } from "@/lib/texto";
import type { EstadoCliente } from "@/types/database";
import { claveBusqueda, coincide, normalizar } from "../../clientes/_componentes/buscar";
import { pagoHoy, UltimoPago } from "./UltimoPago";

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

/**
 * Paso 1 de Registrar pago: la lista de clientes con contrato activo, en orden alfabético, con un buscador arriba.
 * Tocar una fila lleva directo al formulario del pago de ese vehículo o préstamo.
 * El trabajador (cajero o cobrador) ve solo el nombre, la placa (o "Placa en trámite" o "Préstamo"), la empresa
 * y la fecha del último pago (para ver a quién ya le registró hoy); el administrador ve además el documento y el semáforo.
 */
export function BuscarContrato({
  estados,
  vehiculos,
  esAdmin,
  alElegir,
}: {
  estados: EstadoCliente[];
  /** con varios contratos: "Vehículo 1, 2…" o "Préstamo" y su tipo/marca, para no confundirlos */
  vehiculos?: Map<string, InfoVehiculo>;
  /** el trabajador ve solo nombre, placa y empresa (sin documento ni semáforo) */
  esAdmin: boolean;
  alElegir: (contratoId: string) => void;
}) {
  const empresa = useEmpresa();
  const [busca, setBusca] = useState("");

  // Lista ordenada y su texto de búsqueda, normalizado una sola vez (no en cada tecla).
  // El DNI se puede buscar aunque el trabajador no lo vea en la lista.
  const indice = useMemo(() => {
    const numero = (e: EstadoCliente) => vehiculos?.get(e.contrato_id)?.numero ?? 0;
    return [...filtrarPorEmpresa(estados, empresa)]
      .sort((a, b) => alfabetico(a.cliente, b.cliente) || numero(a) - numero(b))
      .map((e) => ({
        estado: e,
        clave: claveBusqueda(nombreConElvis(e.cliente, e.de_elvis, e.de_andres), e.dni, e.placa, e.otras_placas, e.color_vehiculo, e.empresa, e.tipo === "prestamo" ? "préstamo" : !e.placa ? "placa en trámite" : null),
      }));
  }, [estados, empresa, vehiculos]);

  const q = normalizar(busca);
  const lista = useMemo(() => (q ? indice.filter(({ clave }) => coincide(clave, q)) : indice).map(({ estado }) => estado), [indice, q]);
  const nClientes = useMemo(() => new Set(lista.map((e) => e.cliente_id)).size, [lista]);
  // clientes con algún pago de hoy: los que ya se registraron
  const nPagaronHoy = useMemo(() => new Set(lista.filter((e) => pagoHoy(e.ultimo_pago)).map((e) => e.cliente_id)).size, [lista]);

  return (
    <>
      <TituloPagina titulo="Registrar pago" sub="Busca al cliente o tócalo en la lista." />
      <div className="sticky top-[4.25rem] z-20 -mx-1 mb-2 bg-fondo px-1 pt-1 pb-2">
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Nombre, DNI o placa"
          aria-label="Buscar cliente"
          className="min-h-14 w-full rounded-2xl border border-borde bg-superficie px-5 text-lg focus:border-marca focus:ring-3 focus:ring-marca/20 focus:outline-none"
        />
        {lista.length > 0 && (
          <p className="mt-2 px-1 text-sm text-tenue">
            {nClientes} {nClientes === 1 ? "cliente" : "clientes"}
            {q ? " encontrados" : ""}
            {nPagaronHoy > 0 && (
              <>
                {" · "}
                <b className="text-verde">{nPagaronHoy} con pago de hoy</b>
              </>
            )}
            {" · "}toca uno para registrar su pago
          </p>
        )}
      </div>
      <ul className="flex flex-col gap-2" aria-label="Clientes con contrato activo">
        {lista.map((e) => (
          <li key={e.contrato_id}>
            <FilaCliente estado={e} vehiculo={vehiculos?.get(e.contrato_id)} esAdmin={esAdmin} alElegir={alElegir} />
          </li>
        ))}
      </ul>
      {q && lista.length === 0 && <p className="p-4 text-center text-tenue">No se encontró ningún cliente con contrato activo.</p>}
      {!q && lista.length === 0 && <p className="p-4 text-center text-tenue">No hay clientes con contrato activo.</p>}
    </>
  );
}

/** Una fila de la lista: placa (o "Placa en trámite" o "Préstamo"), nombre, empresa y último pago. */
function FilaCliente({
  estado: e,
  vehiculo: v,
  esAdmin,
  alElegir,
}: {
  estado: EstadoCliente;
  vehiculo?: InfoVehiculo;
  esAdmin: boolean;
  alElegir: (contratoId: string) => void;
}) {
  const prestamo = v?.prestamo ?? e.tipo === "prestamo";
  // con varios préstamos se numeran ("PRÉSTAMO 2") para no confundirlos
  const rotuloPrestamo = (v?.titulo && v.prestamo ? v.titulo : "Préstamo").toUpperCase();
  return (
    <button
      type="button"
      onClick={() => alElegir(e.contrato_id)}
      className="flex min-h-16 w-full items-center gap-3 rounded-2xl border border-borde bg-superficie px-4 py-2.5 text-left hover:border-marca focus-visible:border-marca"
    >
      <span className="flex w-[8.75rem] shrink-0 flex-col items-start gap-1 sm:w-36">
        {prestamo ? (
          <span className="rounded-full bg-marca-suave px-2 py-0.5 text-xs font-bold whitespace-nowrap text-marca-oscura">{rotuloPrestamo}</span>
        ) : (
          <>
            <Placa placa={e.placa} tramite={!e.placa} tamano="chico" color={e.color_vehiculo} />
            <OtrasPlacas placas={e.otras_placas_color ?? e.otras_placas} />
          </>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold break-words">{nombreConElvis(e.cliente, e.de_elvis, e.de_andres)}</span>
        <span className="block text-sm text-tenue">
          {e.empresa}
          {esAdmin && (
            <>
              {" · "}
              {textoDocumento(e.dni, e.tipo_doc)}
              {(v?.total ?? 1) > 1 && !prestamo && (
                <b className="text-marca">
                  {" · "}
                  {v?.titulo}
                  {v?.descripcion ? ` (${v.descripcion})` : ""}
                </b>
              )}
            </>
          )}
        </span>
        <UltimoPago fecha={e.ultimo_pago} className="mt-0.5 block" />
      </span>
      {esAdmin && <EtiquetaSemaforo color={e.color} semanas={e.semanas_atraso} frecuencia={e.frecuencia} />}
    </button>
  );
}
