"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useSesion } from "@/components/layout/Sesion";
import { esCajero } from "@/components/layout/menu";
import { camposDesdeSistema, camposFaltantes, camposGuardados, htmlContrato, type CamposContrato } from "@/components/reportes/ContratoImpreso";
import { Aviso, Boton, Cargando, TituloPagina, fechaLima, useCarga } from "@/components/ui";
import type { Moto } from "@/types/database";
import { FormularioContrato } from "./_componentes/FormularioContrato";

/**
 * Llenado guiado del contrato de alquiler venta: se completa aquí y el PDF sale listo para firmar.
 * Los administradores lo llenan y corrigen cuando quieran. El cajero de oficina lo llena UNA SOLA VEZ:
 * ya llenado, lo ve en solo lectura y puede imprimirlo; si hay un error, lo corrige el señor Andrés.
 */
function DocumentoContrato() {
  const id = useSearchParams().get("id") ?? "";
  const { datos, empresas, esAdmin, perfil } = useSesion();
  const cajero = !esAdmin && esCajero(perfil);

  const { datos: info, cargando, error, recargar } = useCarga(async () => {
    const contrato = await datos.contrato(id);
    if (!contrato) return null;
    const [cliente, motos, cuentas] = await Promise.all([datos.cliente(contrato.cliente_id), datos.motos(), datos.cuentas()]);
    const moto = motos.find((m) => m.id === contrato.moto_id) ?? null;
    const empresa = empresas.find((e) => e.id === contrato.empresa_id) ?? null;
    if (!cliente || !moto || !empresa) return null;
    const base = camposDesdeSistema(empresa, cliente, moto, contrato, cuentas, fechaLima());
    return {
      contrato,
      cliente,
      moto,
      empresa,
      iniciales: camposGuardados(base, contrato.documento),
      // contrato con varios vehículos: los demás salen en el contrato con sus datos
      extras: motos.filter((m) => m.contrato_id === contrato.id && m.id !== contrato.moto_id).sort((a, b) => (a.creado_en ?? "").localeCompare(b.creado_en ?? "")),
      cuentas: cuentas.filter((c) => c.empresa_id === empresa.id || !c.empresa_id).map((c) => c.nombre), // las de la empresa y los Yape/Plin personales
    };
  }, [datos, id, empresas]);

  if (!esAdmin && !cajero)
    return (
      <div className="rounded-2xl border border-borde bg-superficie p-8 text-center">
        <p className="text-lg font-semibold">Esta pantalla es solo para la oficina.</p>
      </div>
    );
  if (cargando) return <Cargando variante="formulario" />;
  if (error) return <Aviso tipo="error">{error}</Aviso>;
  if (!info) return <Aviso tipo="error">No se encontró el contrato.</Aviso>;

  // el cajero ya no puede cambiar un contrato llenado (la base de datos tampoco lo deja)
  const bloqueado = cajero && Boolean(info.contrato.documento);
  const placa = info.moto.placa ?? (info.moto.placa_tramite ? "placa en trámite" : "sin placa");

  return (
    <>
      <Link href={cajero ? "/contratos/llenar" : `/contratos/ver?id=${info.contrato.id}`} className="mb-2 inline-block font-semibold text-marca">
        {cajero ? "← Volver a contratos por llenar" : "← Volver al contrato"}
      </Link>
      {bloqueado ? (
        <>
          <TituloPagina titulo="Contrato llenado" sub={`${info.cliente.nombres} · ${placa}`} />
          <ContratoSoloLectura campos={info.iniciales} extras={info.extras} />
        </>
      ) : (
        <>
          <TituloPagina
            titulo="Llenar contrato"
            sub={`${info.cliente.nombres} · ${placa}. Paso a paso, todos los datos del contrato: en el papel solo quedan las firmas y las huellas.`}
          />
          {cajero && (
            <div className="mb-4">
              <Aviso tipo="alerta">
                Este contrato lo puedes llenar <b>una sola vez</b>. Revísalo bien antes de guardarlo: después ya no lo podrás cambiar. Si hay un error, lo
                corrige el señor Andrés.
              </Aviso>
            </div>
          )}
          <FormularioContrato key={info.contrato.id} {...info} soloUnaVez={cajero} alTerminar={recargar} />
        </>
      )}
    </>
  );
}

/** Contrato ya llenado, para el cajero: no se puede cambiar, solo verlo e imprimirlo para que el cliente lo firme. */
function ContratoSoloLectura({ campos, extras }: { campos: CamposContrato; extras: Moto[] }) {
  const [aviso, setAviso] = useState<string | null>(null);
  // un borrador a medias de la administración todavía no se imprime
  const completo = camposFaltantes(campos).length === 0;

  const imprimir = () => {
    const ventana = window.open("", "_blank");
    if (!ventana) return setAviso("El navegador bloqueó la ventana. Permite las ventanas emergentes para este sitio.");
    ventana.document.open();
    ventana.document.write(htmlContrato(campos, { extras }));
    ventana.document.close();
  };

  return (
    <div className="flex flex-col gap-4">
      <Aviso tipo="info">🔒 Este contrato ya fue llenado y no se puede cambiar. Si tiene algún error, avísale al señor Andrés para que lo corrija.</Aviso>
      {!completo && <Aviso tipo="alerta">La administración todavía está completando este contrato: aún no se puede imprimir.</Aviso>}
      {aviso && (
        <Aviso tipo="error" alCerrar={() => setAviso(null)}>
          {aviso}
        </Aviso>
      )}
      {completo && (
        <div>
          <Boton tamano="grande" onClick={imprimir}>
            🖨️ Imprimir contrato
          </Boton>
        </div>
      )}
      <iframe
        title="Contrato llenado"
        sandbox=""
        srcDoc={htmlContrato(campos, { vistaPrevia: true, extras })}
        className="h-[80dvh] w-full rounded-2xl border border-borde bg-white"
      />
    </div>
  );
}

export default function PaginaDocumentoContrato() {
  return <DocumentoContrato />;
}
