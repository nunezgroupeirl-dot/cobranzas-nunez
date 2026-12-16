"use client";
import { useMemo, useState, type FormEvent } from "react";
import { useSesion } from "@/components/layout/Sesion";
import { Aviso, Boton, NOMBRE_MEDIO, Placa, Tarjeta, formatoFecha, formatoSoles, mensajeDeError, useCarga } from "@/components/ui";
import { nombreConElvis } from "@/lib/texto";
import type { PagoOperacion } from "@/types/database";

/**
 * Solo el dueño: escribe un n.º de operación (Yape, Plin, transferencia) y ve de qué cliente vino ese pago.
 * Pensado para rastrear un depósito si llega una denuncia por un yape.
 */
export function BuscarOperacion() {
  const { datos } = useSesion();
  const [nro, setNro] = useState("");
  const [res, setRes] = useState<PagoOperacion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [buscando, setBuscando] = useState(false);
  // documentos de los clientes del señor Elvis: su nombre sale con "(Elvis)"
  const { datos: clientes } = useCarga(() => datos.clientes(), [datos]);
  const dniElvis = useMemo(() => new Set((clientes ?? []).filter((c) => c.de_elvis && c.dni).map((c) => c.dni as string)), [clientes]);
  // color del vehículo por su placa (la búsqueda trae la placa, no el color)
  const { datos: motos } = useCarga(() => datos.motos(), [datos]);
  const colorDe = useMemo(() => new Map((motos ?? []).filter((m) => m.placa).map((m) => [m.placa as string, m.color])), [motos]);
  // cliente de Elvis con un vehículo del señor Andrés: se reconoce por la placa en sus contratos activos
  const { datos: estado } = useCarga(() => datos.estadoClientes(), [datos]);
  const placasDeAndres = useMemo(() => new Set((estado ?? []).filter((e) => e.de_andres && e.placa).map((e) => e.placa as string)), [estado]);

  const buscar = async (e: FormEvent) => {
    e.preventDefault();
    const q = nro.trim();
    if (!q) return;
    setBuscando(true);
    setError(null);
    setRes(null);
    try {
      setRes(await datos.buscarPorOperacion(q));
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setBuscando(false);
    }
  };

  const verCaptura = async (ruta: string) => {
    try {
      const url = await datos.urlArchivo("evidencias", ruta);
      if (url) window.open(url, "_blank", "noopener");
    } catch {
      /* sin captura disponible */
    }
  };

  return (
    <Tarjeta className="mt-4" titulo="Buscar por N.º de operación">
      <p className="mb-3 text-sm text-tenue">
        Escribe el número de operación de un Yape, Plin o transferencia para ver de qué cliente vino ese pago.
      </p>
      <form onSubmit={buscar} className="flex flex-col gap-2 sm:flex-row">
        <input
          value={nro}
          onChange={(e) => setNro(e.target.value)}
          inputMode="numeric"
          placeholder="N.º de operación"
          aria-label="N.º de operación"
          autoComplete="off"
          className="num min-h-12 flex-1 rounded-xl border border-borde bg-superficie px-4 font-semibold focus:border-marca focus:ring-3 focus:ring-marca/20 focus:outline-none"
        />
        <Boton type="submit" cargando={buscando}>
          Buscar
        </Boton>
      </form>

      {error && (
        <div className="mt-3">
          <Aviso tipo="error">{error}</Aviso>
        </div>
      )}
      {res && res.length === 0 && (
        <div className="mt-3">
          <Aviso tipo="alerta">No se encontró ningún pago con ese número de operación.</Aviso>
        </div>
      )}
      {res && res.length > 0 && (
        <ul className="mt-3 flex flex-col gap-3">
          {res.map((p) => (
            <li key={p.pago_id} className={`rounded-xl border p-4 ${p.anulado ? "border-rojo/40 bg-rojo-suave/30" : "border-borde bg-fondo"}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold">{nombreConElvis(p.cliente, !!p.dni && dniElvis.has(p.dni), !!p.placa && placasDeAndres.has(p.placa))}</span>
                <span className="num font-display text-xl font-bold text-verde">{formatoSoles(p.monto)}</span>
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                {p.tipo === "prestamo" ? (
                  <span className="rounded-full bg-marca-suave px-2 py-0.5 text-xs font-bold text-marca-oscura">PRÉSTAMO</span>
                ) : (
                  <Placa placa={p.placa} tramite={!p.placa} tamano="chico" color={p.placa ? colorDe.get(p.placa) : null} />
                )}
                <span className="text-tenue">{p.empresa}</span>
              </p>
              <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                <dt className="text-tenue">Fecha</dt>
                <dd className="num text-right">{formatoFecha(p.fecha_pago)}</dd>
                <dt className="text-tenue">Medio</dt>
                <dd className="text-right">
                  {NOMBRE_MEDIO[p.medio]}
                  {p.entidad_origen ? ` · ${p.entidad_origen}` : ""}
                </dd>
                <dt className="text-tenue">Cuenta destino</dt>
                <dd className="text-right">{p.cuenta ?? "—"}</dd>
                <dt className="text-tenue">N.º operación</dt>
                <dd className="num text-right">{p.nro_operacion ?? "—"}</dd>
                <dt className="text-tenue">Documento</dt>
                <dd className="num text-right">{p.dni ?? "—"}</dd>
                <dt className="text-tenue">Lo registró</dt>
                <dd className="text-right">{p.registrado_por || "—"}</dd>
              </dl>
              {p.anulado && <p className="mt-2 text-sm font-bold text-rojo">Este pago está anulado.</p>}
              <button type="button" onClick={() => verCaptura(p.foto_ruta)} className="mt-2 text-sm font-semibold text-marca hover:underline">
                Ver captura
              </button>
            </li>
          ))}
        </ul>
      )}
    </Tarjeta>
  );
}
