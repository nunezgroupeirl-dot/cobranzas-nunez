"use client";
import type { Cliente, Moto } from "@/types/database";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useSesion } from "@/components/layout/Sesion";
import { useConEmpresa } from "@/components/layout/empresa";
import { Aviso, Boton, BotonEnlace, Cargando, IconoVehiculo, Placa, formatoFecha, formatoSoles, mensajeDeError, textoDocumento, Tarjeta, TituloPagina, useCarga } from "@/components/ui";
import { ModalArchivar } from "../../archivados/_componentes/ModalArchivar";
import { HistorialPagos } from "../../pagos/_componentes/HistorialPagos";
import { EliminarCliente } from "../_componentes/EliminarCliente";
import { TarjetaCronograma, TarjetaDatos, TarjetaSituacion } from "../_componentes/FichaTarjetas";
import { TraspasarVehiculo, TraspasosCliente } from "../_componentes/Traspaso";
import { textoColor } from "@/lib/colorVehiculo";
import { nombreConElvis } from "@/lib/texto";

export default function FichaCliente() {
  const parametros = useSearchParams();
  const id = parametros.get("id") ?? "";
  const { datos, esAdmin, esDueno } = useSesion();
  const conEmpresa = useConEmpresa();
  // ?contrato=… llega desde un vehículo desplegado en la lista de clientes
  const [contratoSel, setContratoSel] = useState<string | null>(() => parametros.get("contrato"));

  const { datos: info, cargando, error, recargar } = useCarga(async () => {
    const [cliente, documentos, estados, contratos, motos, cuentas] = await Promise.all([
      datos.cliente(id),
      datos.documentos(id),
      datos.estadoClientes(),
      datos.contratos(),
      datos.motos(),
      datos.cuentas(),
    ]);
    const susContratos = contratos.filter((c) => c.cliente_id === id).sort((a, b) => b.creado_en.localeCompare(a.creado_en));
    const susMotos = new Set(susContratos.map((c) => c.moto_id));
    const pagos = (await Promise.all(susContratos.map((c) => datos.pagos({ contrato_id: c.id })))).flat();
    return {
      cliente,
      documentos,
      estados: estados.filter((e) => e.cliente_id === id),
      contratos: susContratos,
      // solo las motos de este cliente, indexadas por id
      motos: new Map(motos.filter((m) => susMotos.has(m.id) || (m.contrato_id && susContratos.some((c) => c.id === m.contrato_id))).map((m) => [m.id, m])),
      cuentas,
      pagos: pagos.sort((a, b) => b.fecha_pago.localeCompare(a.fecha_pago) || b.creado_en.localeCompare(a.creado_en)),
    };
  }, [datos, id]);

  const contratoActivo = contratoSel ?? info?.estados[0]?.contrato_id ?? info?.contratos[0]?.id ?? null;
  const { datos: cuotas } = useCarga(async () => (contratoActivo ? datos.cuotas(contratoActivo) : []), [datos, contratoActivo, info]);

  const resumen = useMemo(() => {
    if (!info) return null;
    return {
      estado: info.estados.find((e) => e.contrato_id === contratoActivo) ?? info.estados[0],
      deudaTotal: info.estados.reduce((s, e) => s + e.deuda, 0),
      pagosVigentes: info.pagos.filter((p) => !p.anulado).length,
      motoActiva: info.motos.get(info.contratos.find((c) => c.id === contratoActivo)?.moto_id ?? ""),
    };
  }, [info, contratoActivo]);

  if (cargando && !info) return <Cargando variante="ficha" />;
  if (error) return <Aviso tipo="error">{error}</Aviso>;
  if (!info?.cliente || !resumen) return <Aviso tipo="error">No se encontró el cliente.</Aviso>;

  const { cliente, documentos, contratos, motos, cuentas, pagos } = info;
  const { estado, deudaTotal, pagosVigentes, motoActiva } = resumen;
  // traspaso (solo el señor Andrés): el contrato elegido, si es de vehículo y está activo
  const contratoElegido = contratos.find((c) => c.id === contratoActivo);
  const traspasable = esDueno && contratoElegido?.estado === "activo" && (contratoElegido.tipo ?? "vehiculo") !== "prestamo" && !!contratoElegido.moto_id;
  const saldoElegido = (cuotas ?? []).reduce((s, q) => s + Math.max(0, q.monto - q.monto_pagado), 0);

  return (
    <>
      <Link href={conEmpresa("/clientes")} className="mb-2 inline-block font-semibold text-marca">
        ← Clientes
      </Link>
      <TituloPagina
        titulo={nombreConElvis(cliente.nombres, cliente.de_elvis)}
        sub={
          <span className="flex flex-wrap items-center gap-3">
            <VehiculoCliente moto={motoActiva} placa={estado?.placa} color={estado?.color_vehiculo} />
            <DocumentoCliente dni={cliente.dni} tipo={cliente.tipo_doc} />
          </span>
        }
        accion={
          <>
            {esAdmin && <ClienteDeElvis cliente={cliente} alCambiar={recargar} />}
            {esAdmin && <ArchivarCliente cliente={cliente} alCambiar={recargar} />}
            <EliminarCliente cliente={cliente} contratos={contratos.length} pagos={pagos.length} />
            {esAdmin && (
              <BotonEnlace href={`/clientes/editar?id=${cliente.id}`} variante="secundario">
                Editar
              </BotonEnlace>
            )}
            <AccionPrincipal clienteId={cliente.id} contratoId={estado?.contrato_id} esAdmin={esAdmin} tuvoContratos={contratos.length > 0} />
          </>
        }
      />

      <AvisoArchivado cliente={cliente} />
      {info.estados
        .filter((e) => e.inmovilizar)
        .map((e) => (
          <div key={e.contrato_id} className="mb-4">
            <Aviso tipo="error">
              <b>🚫 Inmovilizar el vehículo{e.placa ? ` ${e.placa}` : ""}{textoColor(e.color_vehiculo) ? ` (${textoColor(e.color_vehiculo).toLowerCase()})` : ""}.</b> Tiene 4 semanas de deuda o más (debe desde el {formatoFecha(e.vencida_desde)}):{" "}
              {formatoSoles(e.deuda)} vencidos.
            </Aviso>
          </div>
        ))}
      <div className="grid gap-4 lg:grid-cols-3">
        <TarjetaSituacion estado={estado} deudaTotal={deudaTotal} />
        <TarjetaDatos cliente={cliente} documentos={documentos} />
      </div>

      {contratos.length === 0 && esAdmin && <FaltaContrato clienteId={cliente.id} />}
      {contratos.length > 0 && esAdmin && (
        <NuevoServicio
          cliente={cliente}
          situacion={info.estados.length > 0 ? "activo" : contratos.every((c) => c.estado === "terminado") ? "pago_todo" : "sin_activos"}
        />
      )}
      {contratos.length > 0 && (
        <TarjetaCronograma
          cliente={cliente}
          empresa={estado?.empresa}
          contratos={contratos}
          motos={motos}
          documentos={documentos}
          contratoActivo={contratoActivo}
          alElegir={setContratoSel}
          cuotas={cuotas}
          soloLectura={!esAdmin}
          alCambiar={recargar}
        />
      )}
      {traspasable && contratoElegido && cuotas && (
        <TraspasarVehiculo
          key={contratoElegido.id}
          contrato={contratoElegido}
          cliente={cliente}
          moto={motos.get(contratoElegido.moto_id)}
          saldo={Math.round(saldoElegido * 100) / 100}
        />
      )}
      {esAdmin && <TraspasosCliente clienteId={cliente.id} />}

      <Tarjeta className="mt-4" titulo={`Historial de pagos (${pagosVigentes})`}>
        <HistorialPagos pagos={pagos} cuentas={cuentas} alCambiar={recargar} />
      </Tarjeta>

    </>
  );
}

function DocumentoCliente({ dni, tipo }: { dni: string | null; tipo?: Cliente["tipo_doc"] }) {
  return <span className={dni ? "num" : "font-semibold text-amarillo"}>{textoDocumento(dni, tipo)}</span>;
}

/**
 * Con contrato activo: registrar pago (todos). Sin ningún contrato: crear uno (solo el dueño).
 * Si ya terminó de pagar todo, los botones de "nuevo préstamo / vehículo" van en el aviso verde (NuevoServicio).
 */
function AccionPrincipal({ clienteId, contratoId, esAdmin, tuvoContratos }: { clienteId: string; contratoId?: string; esAdmin: boolean; tuvoContratos: boolean }) {
  if (contratoId)
    return (
      <BotonEnlace href={`/pagos/nuevo?contrato=${contratoId}`} tamano="grande">
        Registrar pago
      </BotonEnlace>
    );
  if (!esAdmin || tuvoContratos) return null;
  return (
    <BotonEnlace href={`/contratos/nuevo?cliente=${clienteId}`} tamano="grande">
      Crear contrato
    </BotonEnlace>
  );
}

/** El vehículo que el cliente tiene en su poder: ícono, tipo y placa (o "en trámite"). */
function VehiculoCliente({ moto, placa, color }: { moto?: Moto; placa?: string | null; color?: string | null }) {
  if (!moto) return placa ? <Placa placa={placa} tamano="grande" color={color} /> : null;
  return (
    <>
      <IconoVehiculo tipo={moto.tipo} className="h-8 w-11" conTexto />
      <Placa placa={moto.placa} tramite={moto.placa_tramite} tamano="grande" color={moto.color} />
    </>
  );
}

/**
 * Para darle otro préstamo o vehículo a un cliente que ya tiene (o tuvo) contratos. Lo anterior queda guardado
 * tal cual en su ficha (pestañas del cronograma); nunca se edita un préstamo ya pagado para reusarlo.
 * Si ya terminó de pagar todo, sale destacado; si aún paga algo, discreto.
 */
function NuevoServicio({ cliente, situacion }: { cliente: Cliente; situacion: "activo" | "pago_todo" | "sin_activos" }) {
  const nombre = cliente.nombres.split(" ")[0];
  const terminoTodo = situacion === "pago_todo";
  const botones = (
    <div className="flex flex-wrap gap-2">
      <BotonEnlace href={`/prestamos/nuevo?cliente=${cliente.id}`} variante={terminoTodo ? "primario" : "secundario"}>
        + Nuevo préstamo
      </BotonEnlace>
      <BotonEnlace href={`/contratos/nuevo?cliente=${cliente.id}`} variante="secundario">
        + Nuevo vehículo y contrato
      </BotonEnlace>
    </div>
  );
  if (terminoTodo)
    return (
      <section aria-label="Cliente sin deudas" className="mt-4 flex flex-col gap-3 rounded-2xl border-2 border-verde/50 bg-verde-suave p-4 sm:flex-row sm:items-center">
        <div className="flex-1">
          <p className="font-bold text-verde">✓ {nombre} ya terminó de pagar todo</p>
          <p className="text-sm">
            Sus préstamos y vehículos quedan guardados abajo como historial. Si sigue con la empresa, regístrale uno <b>nuevo</b>: no edites el que ya pagó.
          </p>
        </div>
        {botones}
      </section>
    );
  // sin contratos activos porque alguno se cerró (vehículo recuperado o pasado a otra persona): no "terminó de pagar"
  if (situacion === "sin_activos")
    return (
      <section aria-label="Cliente sin contratos activos" className="mt-4 flex flex-col gap-3 rounded-2xl border border-borde bg-superficie p-4 sm:flex-row sm:items-center">
        <div className="flex-1">
          <p className="font-bold">{nombre} no tiene contratos activos</p>
          <p className="text-sm text-tenue">Sus contratos cerrados quedan abajo como historial, con sus pagos. Si vuelve con la empresa, regístrale uno nuevo.</p>
        </div>
        {botones}
      </section>
    );
  return (
    <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-borde bg-superficie p-3 sm:flex-row sm:items-center">
      <p className="flex-1 text-sm text-tenue">¿Otro préstamo o vehículo para {nombre}? Se registra aparte, con su propio cronograma.</p>
      {botones}
    </div>
  );
}

/** Cliente registrado sin contrato: lleva al paso 2 (moto, placa, cronograma y contrato). */
function FaltaContrato({ clienteId }: { clienteId: string }) {
  return (
    <div className="mt-4 flex flex-col gap-3 rounded-2xl border-2 border-amarillo bg-amarillo-suave p-4 sm:flex-row sm:items-center">
      <div className="flex-1">
        <p className="font-bold">Falta el paso 2: vehículo, placa y cronograma</p>
        <p className="text-sm">Este cliente aún no tiene vehículo ni cronograma de pagos. Regístralos con el contrato: sale listo para imprimir y firmar.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <BotonEnlace href={`/contratos/nuevo?cliente=${clienteId}`}>Registrar vehículo y contrato →</BotonEnlace>
        <BotonEnlace href={`/prestamos/nuevo?cliente=${clienteId}`} variante="secundario">
          o darle un préstamo
        </BotonEnlace>
      </div>
    </div>
  );
}

/** Botón "Archivar" (el cliente ya no está en la empresa). Si ya está archivado, "Restaurar". */
/**
 * El señor Andrés indica qué clientes le pertenecen al señor Elvis (su primo); la mayoría son suyos y no llevan nada.
 * Marcado, el cliente sale con "(Elvis)" junto a su nombre en la ficha, los buscadores y las listas. Se quita igual.
 */
function ClienteDeElvis({ cliente, alCambiar }: { cliente: Cliente; alCambiar: () => void }) {
  const { datos } = useSesion();
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const deElvis = !!cliente.de_elvis;
  const cambiar = async () => {
    setGuardando(true);
    setError(null);
    try {
      await datos.marcarDeElvis(cliente.id, !deElvis);
      alCambiar();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setGuardando(false);
    }
  };
  return (
    <Boton
      variante={deElvis ? "primario" : "secundario"}
      cargando={guardando}
      onClick={cambiar}
      aria-pressed={deElvis}
      title={deElvis ? "Este cliente es del señor Elvis. Toca para quitarlo." : "Toca si este cliente le pertenece al señor Elvis."}
    >
      {error ?? (deElvis ? "✓ Cliente de Elvis" : "Es cliente de Elvis")}
    </Boton>
  );
}

function ArchivarCliente({ cliente, alCambiar }: { cliente: Cliente; alCambiar: () => void }) {
  const { datos } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (cliente.archivado)
    return (
      <Boton
        variante="secundario"
        onClick={async () => {
          try {
            await datos.archivar("cliente", cliente.id, false);
            alCambiar();
          } catch (e) {
            setError(mensajeDeError(e));
          }
        }}
      >
        {error ?? "Restaurar"}
      </Boton>
    );
  return (
    <>
      <Boton variante="fantasma" onClick={() => setAbierto(true)}>
        Archivar
      </Boton>
      {abierto && (
        <ModalArchivar
          tipo="cliente"
          id={cliente.id}
          nombre={cliente.nombres}
          alCerrar={() => setAbierto(false)}
          alTerminar={() => {
            setAbierto(false);
            alCambiar();
          }}
        />
      )}
    </>
  );
}

function AvisoArchivado({ cliente }: { cliente: Cliente }) {
  if (!cliente.archivado) return null;
  const cuando = cliente.archivado_en ? ` el ${formatoFecha(cliente.archivado_en.slice(0, 10))}` : "";
  return (
    <div className="mb-4">
      <Aviso tipo="alerta">
        Cliente archivado{cuando}
        {cliente.archivado_motivo ? ` · ${cliente.archivado_motivo}` : ""}. No sale en las listas; se restaura desde Archivados.
      </Aviso>
    </div>
  );
}
