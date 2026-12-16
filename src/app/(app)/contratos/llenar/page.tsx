"use client";
import Link from "next/link";
import { useMemo } from "react";
import { useSesion } from "@/components/layout/Sesion";
import { filtrarPorEmpresa, useEmpresa } from "@/components/layout/empresa";
import { Aviso, Cargando, Placa, TituloPagina, formatoFecha, useCarga } from "@/components/ui";
import { alfabetico, nombreConElvis } from "@/lib/texto";
import type { Moto } from "@/types/database";

interface Fila {
  contrato_id: string;
  empresa_id: string;
  tipo?: string;
  cliente: string;
  empresa: string;
  moto?: Moto;
  /** fecha de entrega del vehículo (si se anotó) */
  entrega: string | null;
  llenado: boolean;
}

/**
 * Para el cajero de oficina: los contratos de vehículos que faltan llenar y los ya llenados que falta firmar.
 * Cada contrato se llena UNA SOLA VEZ: después se ve en solo lectura y se puede imprimir; si hay un error,
 * lo corrige el señor Andrés. Ve solo la placa, el nombre y la empresa (no los datos del cliente).
 */
export default function ContratosPorLlenar() {
  const { datos, empresas } = useSesion();
  const empresa = useEmpresa();

  const { datos: filas, cargando, error } = useCarga(async () => {
    const [contratos, clientes, motos, documentos] = await Promise.all([datos.contratos(), datos.clientes(), datos.motos(), datos.resumenDocumentos()]);
    const delCliente = new Map(clientes.map((c) => [c.id, c]));
    const motoPorId = new Map(motos.map((m) => [m.id, m]));
    const nombreEmpresa = new Map(empresas.map((e) => [e.id, e.nombre]));
    // los que ya tienen el contrato firmado subido ya no hacen falta aquí
    const firmados = new Set(documentos.flatMap((d) => (d.tipo === "contrato" && d.contrato_id ? [d.contrato_id] : [])));
    return contratos
      .filter((c) => c.estado === "activo" && (c.tipo ?? "vehiculo") !== "prestamo" && c.moto_id && !firmados.has(c.id))
      .map(
        (c): Fila => ({
          contrato_id: c.id,
          empresa_id: c.empresa_id,
          tipo: c.tipo,
          // por contrato: un cliente de Elvis puede tener un vehículo del señor Andrés
          cliente: nombreConElvis(delCliente.get(c.cliente_id)?.nombres, delCliente.get(c.cliente_id)?.de_elvis, c.de_andres),
          empresa: nombreEmpresa.get(c.empresa_id) ?? "",
          moto: motoPorId.get(c.moto_id),
          entrega: c.fecha_entrega ?? null,
          llenado: Boolean(c.documento),
        }),
      )
      .sort((a, b) => alfabetico(a.cliente, b.cliente));
  }, [datos, empresas]);

  const { porLlenar, llenados } = useMemo(() => {
    const visibles = filtrarPorEmpresa(filas ?? [], empresa);
    return { porLlenar: visibles.filter((f) => !f.llenado), llenados: visibles.filter((f) => f.llenado) };
  }, [filas, empresa]);

  if (cargando && !filas) return <Cargando />;

  return (
    <>
      <TituloPagina
        titulo="Contratos por llenar"
        sub={filas ? `${porLlenar.length} por llenar · ${llenados.length} ${llenados.length === 1 ? "llenado" : "llenados"} que falta firmar` : undefined}
      />
      {error && (
        <div className="mb-4">
          <Aviso tipo="error">{error}</Aviso>
        </div>
      )}
      <div className="mb-5">
        <Aviso tipo="info">
          Cada contrato se llena <b>una sola vez</b>. Revísalo bien antes de guardarlo: después ya no se puede cambiar. Si hay un error, lo corrige el señor
          Andrés.
        </Aviso>
      </div>

      <section className="mb-6" aria-label="Contratos por llenar">
        <h2 className="mb-2 font-display text-lg font-bold">Por llenar</h2>
        {porLlenar.length ? (
          <ul className="flex flex-col gap-2">
            {porLlenar.map((f) => (
              <FilaContrato key={f.contrato_id} f={f} />
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl border border-dashed border-borde bg-superficie p-6 text-center text-tenue">No hay contratos por llenar. 🎉</p>
        )}
      </section>

      <section aria-label="Contratos llenados que falta firmar">
        <h2 className="mb-1 font-display text-lg font-bold">Llenados · falta firmar</h2>
        <p className="mb-2 text-sm text-tenue">Ya no se pueden cambiar. Puedes verlos e imprimirlos para que el cliente los firme.</p>
        {llenados.length ? (
          <ul className="flex flex-col gap-2">
            {llenados.map((f) => (
              <FilaContrato key={f.contrato_id} f={f} />
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl border border-dashed border-borde bg-superficie p-6 text-center text-tenue">No hay contratos llenados pendientes de firma.</p>
        )}
      </section>
    </>
  );
}

/** Una fila: placa (o "Placa en trámite"), nombre y empresa, con el botón para llenarlo o para verlo e imprimirlo. */
function FilaContrato({ f }: { f: Fila }) {
  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-borde bg-superficie px-4 py-3 sm:flex-row sm:items-center">
      <span className="w-28 shrink-0 sm:w-36">
        <Placa placa={f.moto?.placa} tramite={!f.moto?.placa} tamano="chico" color={f.moto?.color} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold break-words">{f.cliente}</span>
        <span className="block text-sm text-tenue">
          {f.empresa}
          {f.entrega ? ` · entregado el ${formatoFecha(f.entrega)}` : ""}
        </span>
      </span>
      {f.llenado ? (
        <Link
          href={`/contratos/documento?id=${f.contrato_id}`}
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-borde bg-fondo px-4 font-semibold hover:border-marca"
        >
          🔒 Ver e imprimir
        </Link>
      ) : (
        <Link
          href={`/contratos/documento?id=${f.contrato_id}`}
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-marca px-4 font-bold text-white hover:bg-marca-oscura"
        >
          Llenar contrato
        </Link>
      )}
    </li>
  );
}
