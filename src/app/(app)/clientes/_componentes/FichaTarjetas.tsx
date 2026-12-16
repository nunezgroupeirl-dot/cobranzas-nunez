"use client";
import { useState } from "react";
import { textoColor } from "@/lib/colorVehiculo";
import { numeroWhatsApp } from "@/lib/telefono";
import { BotonPdfCronograma } from "@/components/reportes/PdfCronograma";
import { useSesion } from "@/components/layout/Sesion";
import { Aviso, Boton, BotonEnlace, Cargando, Dato, EtiquetaSemaforo, NOMBRE_DOCUMENTO, NOMBRE_ESTADO_CONTRATO, Placa, Tarjeta, formatoFecha, formatoSoles, mensajeDeError } from "@/components/ui";
import type { Cliente, Contrato, Cuota, Documento, EstadoCliente, Moto } from "@/types/database";
import { CronogramaConComprobantes } from "../../contratos/_componentes/ComprobanteAnterior";
import { Foto } from "./Foto";
import { MapaCliente } from "./MapaCliente";
import { GRUPOS_FOTOS, GRUPO_VEHICULO, TIPOS_VEHICULO, type GrupoFotos } from "./secciones";

/** Semáforo, deuda y próxima cuota del contrato elegido. */
export function TarjetaSituacion({ estado, deudaTotal }: { estado?: EstadoCliente; deudaTotal: number }) {
  return (
    <Tarjeta className="lg:col-span-1" titulo="Situación">
      {estado ? (
        <div className="flex flex-col gap-3">
          <EtiquetaSemaforo color={estado.color} semanas={estado.semanas_atraso} frecuencia={estado.frecuencia} grande />
          <div>
            <p className="text-sm text-tenue">Deuda vencida</p>
            <p className={`num text-3xl font-extrabold ${deudaTotal > 0 ? "text-rojo" : "text-verde"}`}>{formatoSoles(deudaTotal)}</p>
          </div>
          <dl className="grid grid-cols-2 gap-3">
            <Dato etiqueta="Cuota">{formatoSoles(estado.cuota)}</Dato>
            <Dato etiqueta="Próxima cuota">{formatoFecha(estado.proxima_cuota)}</Dato>
            <Dato etiqueta="Último pago">{formatoFecha(estado.ultimo_pago)}</Dato>
            <Dato etiqueta="Empresa">{estado.empresa}</Dato>
          </dl>
        </div>
      ) : (
        <p className="text-tenue">Este cliente no tiene un contrato activo.</p>
      )}
    </Tarjeta>
  );
}

/** Contacto y fotos de documentos. */
export function TarjetaDatos({ cliente, documentos }: { cliente: Cliente; documentos: Documento[] }) {
  return (
    <Tarjeta className="lg:col-span-2" titulo="Datos">
      <dl className="grid gap-3 sm:grid-cols-2">
        <Dato etiqueta={cliente.celular2 ? "Celulares" : "Celular"}>
          {cliente.celular || cliente.celular2 ? (
            <span className="flex flex-col gap-1">
              {[cliente.celular, cliente.celular2]
                .filter((n): n is string => !!n)
                .map((n) => (
                  <span key={n} className="inline-flex items-center gap-3">
                    <a href={`tel:${n}`} className="num text-marca underline">
                      {n}
                    </a>
                    <a href={`https://wa.me/${numeroWhatsApp(n)}`} target="_blank" rel="noreferrer" className="rounded-lg bg-verde-suave px-2 py-0.5 text-sm font-bold text-verde">
                      WhatsApp
                    </a>
                  </span>
                ))}
            </span>
          ) : null}
        </Dato>
        <Dato etiqueta="Dirección">{cliente.direccion}</Dato>
        <div className="sm:col-span-2">
          <Dato etiqueta="Referencia">{cliente.referencia}</Dato>
        </div>
        <div className="sm:col-span-2">
          <Dato etiqueta="Recomendado por">{cliente.recomendado_por}</Dato>
        </div>
      </dl>
      <h3 className="mt-4 mb-2 font-bold">Ubicación</h3>
      <MapaCliente ubicacion={cliente.ubicacion} direccion={cliente.direccion} nombre={cliente.nombres} />
      <h3 className="mt-4 mb-2 font-bold">Fotos</h3>
      {/* las del vehículo salen en el cronograma de cada vehículo */}
      <GaleriaFotos grupos={GRUPOS_FOTOS} documentos={documentos.filter((d) => !d.moto_id && !TIPOS_VEHICULO.has(d.tipo))} nombre={cliente.nombres} />
    </Tarjeta>
  );
}

/** Miniaturas por grupo (se amplían al tocarlas). */
function GaleriaFotos({ grupos, documentos, nombre, vacio = "Sin fotos todavía." }: { grupos: GrupoFotos[]; documentos: Documento[]; nombre: string; vacio?: string }) {
  if (!documentos.length) return <p className="text-sm text-tenue">{vacio}</p>;
  return (
    <div className="flex flex-col gap-3">
      {grupos.map((g) => {
        const espacios = g.espacios.flatMap((e) => documentos.filter((d) => d.tipo === e.tipo).map((d) => ({ d, etiqueta: e.etiqueta })));
        if (!espacios.length) return null;
        return (
          <section key={g.titulo} className="flex flex-col gap-1.5">
            <h4 className="text-sm font-semibold text-tenue">{g.titulo}</h4>
            <div className="flex flex-wrap gap-2">
              {espacios.map(({ d, etiqueta }) => (
                <figure key={d.id} className="flex w-20 flex-col gap-1">
                  <Foto bucket="documentos" ruta={d.ruta} titulo={`${NOMBRE_DOCUMENTO[d.tipo]} · ${nombre}`} className="size-20" />
                  <figcaption className="truncate text-xs leading-tight font-semibold" title={etiqueta}>
                    {etiqueta}
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/**
 * Cómo se llama cada contrato en sus pestañas, en el orden en que se registraron: "Vehículo 1", "Vehículo 2"…
 * y "Préstamo" (o "Préstamo 1", "Préstamo 2"… si tuvo varios). Vehículos y préstamos se cuentan por separado.
 */
function etiquetasContratos(enOrden: Contrato[]): Map<string, string> {
  const esP = (c: Contrato) => (c.tipo ?? "vehiculo") === "prestamo";
  const totalPrestamos = enOrden.filter(esP).length;
  const n = { v: 0, p: 0 };
  return new Map(
    enOrden.map((c) => {
      if (esP(c)) return [c.id, totalPrestamos > 1 ? `Préstamo ${++n.p}` : "Préstamo"];
      return [c.id, `Vehículo ${++n.v}`];
    }),
  );
}

/** "CVN298", "En trámite" o "Sin placa". */
const textoPlaca = (m?: Moto) => m?.placa ?? (m?.placa_tramite ? "Placa en trámite" : "Sin placa");

interface PropsCronograma {
  cliente: Cliente;
  empresa?: string;
  contratos: Contrato[];
  motos: Map<string, Moto>;
  /** para mostrar las fotos de cada vehículo */
  documentos: Documento[];
  contratoActivo: string | null;
  alElegir: (id: string) => void;
  cuotas: Cuota[] | null;
  /** cajero de oficina: sin enlace al contrato */
  soloLectura?: boolean;
  /** tras subir el comprobante de cuotas del cuaderno */
  alCambiar: () => void;
}

/**
 * Cronograma del vehículo elegido. Con varios vehículos, una pestaña por cada uno ("Vehículo 1 · placa"),
 * en el orden en que se registraron; cada uno con sus fotos.
 */
export function TarjetaCronograma({ cliente, empresa, contratos, motos, documentos, contratoActivo, alElegir, cuotas, soloLectura, alCambiar }: PropsCronograma) {
  const { esAdmin } = useSesion();
  const contrato = contratos.find((c) => c.id === contratoActivo);
  const esPrestamo = (contrato?.tipo ?? "vehiculo") === "prestamo";
  const moto = contrato ? motos.get(contrato.moto_id) : undefined;
  const enOrden = [...contratos].sort((a, b) => a.creado_en.localeCompare(b.creado_en));
  const etiquetas = etiquetasContratos(enOrden);
  const varios = contratos.length > 1;
  const fotosMoto = moto ? documentos.filter((d) => d.moto_id === moto.id) : [];
  return (
    <Tarjeta
      className="mt-4"
      titulo={
        esPrestamo
          ? `${(etiquetas.get(contratoActivo ?? "") ?? "Préstamo") === "Préstamo" ? "Préstamo de dinero" : etiquetas.get(contratoActivo ?? "")}${empresa ? ` · ${empresa}` : ""}`
          : moto
            ? `${varios ? (etiquetas.get(contratoActivo ?? "") ?? "Vehículo") : "Cronograma"} · ${textoPlaca(moto)} (${[moto.marca, moto.tipo, textoColor(moto.color).toLowerCase()].filter(Boolean).join(" ")})${empresa ? ` · ${empresa}` : ""}`
            : "Cronograma"
      }
      accion={
        <div className="flex flex-wrap items-center gap-2">
          {contrato && cuotas && (moto || esPrestamo) && (
            <BotonPdfCronograma
              cliente={cliente.nombres}
              dni={cliente.dni}
              tipoDoc={cliente.tipo_doc}
              placa={esPrestamo ? null : (moto?.placa ?? (moto?.placa_tramite ? "PLACA EN TRÁMITE" : null))}
              prestamo={esPrestamo}
              empresa={empresa ?? ""}
              contrato={contrato}
              cuotas={cuotas}
            />
          )}
          {contrato && soloLectura !== true && !esPrestamo && (
            <BotonEnlace href={`/contratos/ver?id=${contrato.id}`} variante="fantasma" tamano="chico">
              Ver contrato
            </BotonEnlace>
          )}
        </div>
      }
    >
      {varios && (
        <div role="tablist" aria-label="Vehículos del cliente" className="-mt-1 mb-4 flex flex-wrap gap-2">
          {enOrden.map((c) => {
            const m = motos.get(c.moto_id);
            const elegido = c.id === contratoActivo;
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={elegido}
                onClick={() => alElegir(c.id)}
                className={`flex min-h-11 flex-col items-start rounded-xl border-2 px-3 py-1.5 text-left leading-tight ${elegido ? "border-marca bg-marca-suave" : "border-borde bg-superficie hover:border-marca/60"}`}
              >
                <span className="text-sm font-bold">{etiquetas.get(c.id)}</span>
                <span className={`text-xs font-semibold ${(c.tipo ?? "vehiculo") === "prestamo" || m?.placa ? "" : "text-amarillo"}`}>
                  {(c.tipo ?? "vehiculo") === "prestamo" ? "dinero" : `${textoPlaca(m)}${textoColor(m?.color) ? ` · ${textoColor(m?.color)}` : ""}`}
                  {c.estado !== "activo" ? ` · ${NOMBRE_ESTADO_CONTRATO[c.estado]}` : ""}
                </span>
                {cliente.de_elvis && <span className="text-xs font-semibold text-marca-oscura">{c.de_andres ? "Del señor Andrés" : "Del señor Elvis"}</span>}
              </button>
            );
          })}
        </div>
      )}
      {contrato?.estado === "terminado" && (
        <div className="mb-4">
          <Aviso tipo="exito">
            <b>{esPrestamo ? "Préstamo pagado" : "Contrato pagado"} completo.</b> Queda guardado aquí como historial. Si el cliente pide otro, regístralo
            como nuevo (botones de arriba): así este no cambia.
          </Aviso>
        </div>
      )}
      {contrato?.estado === "anulado" && (
        <div className="mb-4">
          <Aviso tipo="info">
            <b>Contrato cerrado{contrato.cerrado_motivo ? `: ${contrato.cerrado_motivo}` : ""}.</b> Queda aquí como historial, con sus pagos; ya no cuenta como
            deuda.{moto && moto.cliente_id && moto.cliente_id !== contrato.cliente_id ? " El vehículo ahora está registrado a nombre de otro cliente." : ""}
          </Aviso>
        </div>
      )}
      {contrato && cliente.de_elvis && (
        <DuenoDelVehiculo contrato={contrato} prestamo={esPrestamo} puedeCambiar={esAdmin && soloLectura !== true && contrato.estado === "activo"} alCambiar={alCambiar} />
      )}
      {contrato && moto && <VehiculosDelContrato contrato={contrato} principal={moto} motos={motos} />}
      {moto && (
        <details className="mb-4 rounded-xl border border-borde p-3" open={fotosMoto.length > 0}>
          <summary className="cursor-pointer font-semibold">Fotos de este vehículo ({fotosMoto.length})</summary>
          <div className="mt-3">
            <GaleriaFotos grupos={[GRUPO_VEHICULO]} documentos={fotosMoto} nombre={`${cliente.nombres} · ${textoPlaca(moto)}`} vacio="Sin fotos de este vehículo todavía (se agregan en Editar)." />
          </div>
        </details>
      )}
      {contrato && esAdmin && (contrato.capital != null || contrato.fecha_entrega) && <ResumenCapital contrato={contrato} />}
      {cuotas && contrato ? <CronogramaConComprobantes contrato={contrato} cuotas={cuotas} alGuardar={alCambiar} /> : <Cargando variante="cuotas" />}
    </Tarjeta>
  );
}

/**
 * Cliente del señor Elvis: de quién es este vehículo (o préstamo). Por defecto, del señor Elvis; con el botón se marca
 * que es del señor Andrés y en los buscadores y listas sale "(Andrés)" en vez de "(Elvis)". No toca dinero ni cuotas.
 */
function DuenoDelVehiculo({ contrato, prestamo, puedeCambiar, alCambiar }: { contrato: Contrato; prestamo: boolean; puedeCambiar: boolean; alCambiar: () => void }) {
  const { datos } = useSesion();
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const deAndres = !!contrato.de_andres;
  const este = prestamo ? "Este préstamo" : "Este vehículo";
  const cambiar = async () => {
    setGuardando(true);
    setError(null);
    try {
      await datos.marcarDeAndres(contrato.id, !deAndres);
      alCambiar();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setGuardando(false);
    }
  };
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-borde bg-fondo p-3">
      <p className="text-sm">
        {este} es del <b>señor {deAndres ? "Andrés" : "Elvis"}</b>
        <span className="block text-xs text-tenue">
          {deAndres ? "Aunque el cliente es de Elvis: en los buscadores sale “(Andrés)”." : "El cliente es de Elvis: en los buscadores sale “(Elvis)”."}
        </span>
        {error && <span className="block text-xs font-semibold text-rojo">{error}</span>}
      </p>
      {puedeCambiar && (
        <Boton
          variante={deAndres ? "primario" : "secundario"}
          tamano="chico"
          cargando={guardando}
          onClick={cambiar}
          aria-pressed={deAndres}
          title={deAndres ? `${este} está marcado como del señor Andrés. Toca para quitarlo.` : `Toca si ${este.toLowerCase()} es del señor Andrés.`}
        >
          {deAndres ? `✓ ${este} es del señor Andrés` : `${este} es del señor Andrés`}
        </Boton>
      )}
    </div>
  );
}

/** Capital, interés, GPS y entrega del vehículo (solo administradores: el cliente no lo ve). */
function ResumenCapital({ contrato }: { contrato: Contrato }) {
  const total = contrato.monto_cuota * contrato.nro_cuotas;
  const interes =
    contrato.interes_pct != null
      ? `${contrato.interes_pct.toLocaleString("es-PE")} % ${(contrato.capital ?? 0) >= 12000 ? "al año" : "por mes"}`
      : contrato.interes_mes != null
        ? `${formatoSoles(contrato.interes_mes)} por mes`
        : "—";
  return (
    <dl className="mb-4 grid gap-3 rounded-xl border border-borde bg-fondo p-3 sm:grid-cols-3 lg:grid-cols-6">
      {contrato.capital != null && (
        <>
          <Dato etiqueta="Capital prestado">
            <span className="num font-bold">{formatoSoles(contrato.capital)}</span>
          </Dato>
          <Dato etiqueta="Interés">
            <span className="num font-bold">{interes}</span>
          </Dato>
          {contrato.gps_mes != null && (
            <Dato etiqueta="GPS">
              <span className="num font-bold">{formatoSoles(contrato.gps_mes)} por mes</span>
            </Dato>
          )}
          <Dato etiqueta="Interés y GPS en soles">
            <span className="num font-bold">{formatoSoles(total - contrato.capital)}</span>
          </Dato>
          <Dato etiqueta="Total del cronograma">
            <span className="num font-bold">{formatoSoles(total)}</span>
          </Dato>
        </>
      )}
      {contrato.fecha_entrega && (
        <Dato etiqueta="Entrega del vehículo">
          <span className="font-bold">{formatoFecha(contrato.fecha_entrega)}</span>
        </Dato>
      )}
    </dl>
  );
}

/** Contrato con varios vehículos (venta de 2, 3…): todos los de este cronograma, con su placa. */
function VehiculosDelContrato({ contrato, principal, motos }: { contrato: Contrato; principal: Moto; motos: Map<string, Moto> }) {
  const extras = [...motos.values()].filter((m) => m.contrato_id === contrato.id && m.id !== contrato.moto_id).sort((a, b) => (a.creado_en ?? "").localeCompare(b.creado_en ?? ""));
  if (!extras.length) return null;
  return (
    <div className="mb-4 rounded-xl border-2 border-marca/40 bg-marca-suave/40 p-3">
      <p className="mb-2 font-bold">{extras.length + 1} vehículos en este contrato (un solo cronograma)</p>
      <ul className="flex flex-col gap-1.5">
        {[principal, ...extras].map((m, i) => (
          <li key={m.id} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold">Vehículo {i + 1}</span>
            <Placa placa={m.placa} tramite={m.placa_tramite} tamano="chico" color={m.color} />
            <span className="text-tenue">{[m.tipo, m.marca, m.modelo].filter(Boolean).join(" · ")}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
