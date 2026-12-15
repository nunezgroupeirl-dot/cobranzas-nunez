"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useSesion } from "@/components/layout/Sesion";
import { BotonPdfCronograma } from "@/components/reportes/PdfCronograma";
import { Aviso, Boton, BotonEnlace, Cargando, IconoVehiculo, Placa, Tarjeta, TituloPagina, formatoSoles, useCarga } from "@/components/ui";
import { CronogramaConComprobantes } from "../_componentes/ComprobanteAnterior";
import { ModalCerrarContrato } from "../_componentes/ModalCerrarContrato";
import { ModalCancelarTotal } from "../_componentes/ModalCancelarTotal";
import { AccionesDuenoContrato } from "../_componentes/AccionesDuenoContrato";
import { ResumenContrato } from "../_componentes/ResumenContrato";
import { TarjetaContratoFirmado } from "../_componentes/TarjetaContratoFirmado";

export default function VerContrato() {
  const parametros = useSearchParams();
  const id = parametros.get("id") ?? "";
  const esNuevo = parametros.get("nuevo") === "1";
  const { datos, esAdmin } = useSesion();
  const [cerrando, setCerrando] = useState(false);
  const [cancelando, setCancelando] = useState(false);

  const { datos: info, cargando, error, recargar } = useCarga(async () => {
    const contrato = await datos.contrato(id);
    if (!contrato) return null;
    const [cliente, motos, cuotas, estados, empresas] = await Promise.all([
      datos.cliente(contrato.cliente_id),
      datos.motos(),
      datos.cuotas(id),
      datos.estadoClientes(),
      datos.empresas(),
    ]);
    return {
      contrato,
      cliente,
      moto: motos.find((m) => m.id === contrato.moto_id) ?? null,
      cuotas,
      estado: estados.find((e) => e.contrato_id === id) ?? null,
      empresaDatos: empresas.find((e) => e.id === contrato.empresa_id) ?? null,
      empresa: empresas.find((e) => e.id === contrato.empresa_id)?.nombre ?? "",
    };
  }, [datos, id]);

  if (cargando) return <Cargando variante="ficha" />;
  if (error) return <Aviso tipo="error">{error}</Aviso>;
  if (!info) return <Aviso tipo="error">No se encontró el contrato.</Aviso>;
  const { contrato, cliente, moto, cuotas, estado, empresa, empresaDatos } = info;
  const activo = contrato.estado === "activo";

  return (
    <>
      {cliente && (
        <Link href={`/clientes/ficha?id=${cliente.id}`} className="mb-2 inline-block font-semibold text-marca">
          ← {cliente.nombres}
        </Link>
      )}
      {esNuevo && (
        <div className="mb-4">
          <Aviso tipo="exito">Contrato creado con sus {contrato.nro_cuotas} cuotas.</Aviso>
        </div>
      )}
      <TituloPagina
        titulo="Contrato"
        sub={
          <span className="flex flex-wrap items-center gap-3">
            <IconoVehiculo tipo={moto?.tipo} className="h-8 w-11" />
            <Placa placa={moto?.placa} tramite={moto?.placa_tramite} tamano="grande" color={moto?.color} />
            <span>
              {cliente?.nombres ?? ""} · {empresa}
            </span>
          </span>
        }
        accion={
          <>
            {cliente && moto && (
              <BotonPdfCronograma cliente={cliente.nombres} dni={cliente.dni} tipoDoc={cliente.tipo_doc} placa={moto.placa ?? (moto.placa_tramite ? "PLACA EN TRÁMITE" : null)} empresa={empresa} contrato={contrato} cuotas={cuotas} />
            )}
            <AccionesDuenoContrato contrato={contrato} placa={moto?.placa ?? undefined} clienteId={cliente?.id} alCambiar={recargar} />
            {activo && esAdmin && (
              <Boton variante="secundario" tamano="grande" onClick={() => setCerrando(true)}>
                Cerrar contrato
              </Boton>
            )}
            {activo && esAdmin && (
              <Boton variante="secundario" tamano="grande" onClick={() => setCancelando(true)}>
                Cancelar todo
              </Boton>
            )}
            {activo && (
              <BotonEnlace href={`/pagos/nuevo?contrato=${contrato.id}`} tamano="grande">
                Registrar pago
              </BotonEnlace>
            )}
          </>
        }
      />
      <ResumenContrato contrato={contrato} cuotas={cuotas} estado={estado} moto={moto} />
      <TarjetaContratoFirmado contrato={contrato} cliente={cliente} moto={moto} empresa={empresaDatos} />
      <Tarjeta className="mt-4" titulo="Cronograma">
        <CronogramaConComprobantes contrato={contrato} cuotas={cuotas} alGuardar={recargar} />
      </Tarjeta>
      {contrato.estado === "terminado" && (contrato.descuento ?? 0) > 0 && (
        <div className="mb-4">
          <Aviso tipo="exito">Contrato cancelado antes del plazo: se descontaron {formatoSoles(contrato.descuento ?? 0)} de interés no usado.</Aviso>
        </div>
      )}
      {cancelando && (
        <ModalCancelarTotal
          abierto={cancelando}
          contrato={contrato}
          cuotas={cuotas}
          alCerrar={() => setCancelando(false)}
          alTerminar={() => {
            setCancelando(false);
            recargar();
          }}
        />
      )}
      <ModalCerrarContrato
        contratoId={contrato.id}
        placa={moto?.placa ?? undefined}
        abierto={cerrando}
        alCerrar={() => setCerrando(false)}
        alTerminar={() => {
          setCerrando(false);
          recargar();
        }}
      />
    </>
  );
}
