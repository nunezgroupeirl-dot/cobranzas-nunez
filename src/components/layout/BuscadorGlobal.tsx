"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { EtiquetaSemaforo, Placa, formatoFecha, formatoSoles, textoDocumento } from "@/components/ui";
import { claveBusqueda, coincide, nombreConElvis, normalizar } from "@/lib/texto";
import type { ClienteOperacion, EstadoCliente } from "@/types/database";
import { useSesion } from "./Sesion";
import { esRuta, veClientes } from "./menu";

const MAXIMO = 8;
/** Los datos de la búsqueda se reutilizan 1 minuto para que abrir y cerrar sea instantáneo. */
const VIGENCIA_MS = 60_000;
/** Espera a que se deje de escribir antes de buscar el n.º de operación en la base. */
const ESPERA_OPERACION_MS = 300;

/** Cliente con contrato activo, o registrado sin contrato (solo para quien ve fichas). */
type Fila = EstadoCliente & {
  sin_contrato?: boolean;
  /** encontrado por n.º de operación en un contrato que ya terminó o se cerró */
  cerrado?: boolean;
  /** armado desde la búsqueda por n.º de operación: no trae semáforo */
  sin_estado?: boolean;
};
/** Un resultado: el cliente y, si se encontró por un n.º de operación, ese pago. */
type Resultado = { fila: Fila; op?: ClienteOperacion };

/** ¿Lo escrito puede ser un n.º de operación? Al menos 4 letras o números y algún número. */
const pareceOperacion = (t: string) => {
  const limpio = t.replace(/[^0-9a-z]/gi, "");
  return limpio.length >= 4 && /\d/.test(limpio);
};

const esCampoDeTexto = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

/**
 * Búsqueda rápida desde cualquier pantalla: Ctrl+K (⌘K en Mac) o la tecla "/".
 * Escribe nombre, DNI, placa o N.º de operación (también los del cronograma); Enter abre la ficha y "Cobrar" va directo a registrar el pago.
 */
export function BuscadorGlobal() {
  const { datos, perfil } = useSesion();
  const conFicha = veClientes(perfil);
  // el cobrador de calle no registra pagos: solo ve a quién buscar (sin botón Cobrar)
  const deRuta = esRuta(perfil);
  const router = useRouter();
  const dialogo = useRef<HTMLDialogElement>(null);
  const cache = useRef<{ en: number; filas: Fila[] } | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const [filas, setFilas] = useState<Fila[] | null>(null);
  const [marcado, setMarcado] = useState(0);
  // clientes encontrados por un n.º de operación registrado a su nombre (pagos y comprobantes del cronograma)
  const [operaciones, setOperaciones] = useState<{ texto: string; lista: ClienteOperacion[] } | null>(null);
  const buscaOperacion = abierto && pareceOperacion(texto);

  useEffect(() => {
    if (!buscaOperacion) return;
    let vigente = true;
    const espera = setTimeout(() => {
      datos
        .buscarClientePorOperacion(texto)
        .then((lista) => vigente && setOperaciones({ texto, lista }))
        .catch(() => vigente && setOperaciones({ texto, lista: [] }));
    }, ESPERA_OPERACION_MS);
    return () => {
      vigente = false;
      clearTimeout(espera);
    };
  }, [buscaOperacion, texto, datos]);

  const abrir = () => {
    setTexto("");
    setMarcado(0);
    setAbierto(true);
    const vigente = cache.current && Date.now() - cache.current.en < VIGENCIA_MS;
    if (vigente && cache.current) {
      setFilas(cache.current.filas);
      return;
    }
    Promise.all([datos.estadoClientes(), conFicha ? datos.clientes() : Promise.resolve([])])
      .then(([estado, clientes]) => {
        // también los clientes recién registrados que aún no tienen contrato (sin los archivados)
        const conContrato = new Set(estado.map((e) => e.cliente_id));
        const sinContrato: Fila[] = clientes
          .filter((c) => !c.archivado && !conContrato.has(c.id))
          .map((c) => ({ ...estado[0], contrato_id: "", cliente_id: c.id, cliente: c.nombres, dni: c.dni, placa: null, otras_placas: null, color_vehiculo: null, otras_placas_color: null, empresa: "", sin_contrato: true, de_elvis: c.de_elvis ?? false, de_andres: false }));
        const r: Fila[] = [...estado, ...sinContrato];
        cache.current = { en: Date.now(), filas: r };
        setFilas(r);
      })
      .catch(() => setFilas([]));
  };

  // Atajos de teclado globales
  useEffect(() => {
    const tecla = (e: globalThis.KeyboardEvent) => {
      const atajo = (e.key === "k" || e.key === "K") && (e.ctrlKey || e.metaKey);
      const barra = e.key === "/" && !esCampoDeTexto(e.target);
      if (!atajo && !barra) return;
      e.preventDefault();
      abrir();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
    // abrir solo usa refs y setters estables
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos]);

  // Abrir y cerrar el <dialog> nativo (atrapa el foco y cierra con Escape)
  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);

  // con "(Elvis)" en el nombre: buscar "elvis" trae a los clientes del señor Elvis
  const indice = useMemo(() => (filas ?? []).map((e) => ({ e, clave: claveBusqueda(nombreConElvis(e.cliente, e.de_elvis, e.de_andres), e.dni, e.placa, e.otras_placas, e.color_vehiculo) })), [filas]);
  const resultados = useMemo(() => {
    const q = normalizar(texto);
    if (!q) return [];
    const r: Resultado[] = [];
    for (const { e, clave } of indice) {
      if (coincide(clave, q)) r.push({ fila: e });
      if (r.length === MAXIMO) break;
    }
    // después, los encontrados por n.º de operación (solo la respuesta de lo que está escrito ahora)
    if (buscaOperacion && operaciones?.texto === texto) {
      for (const op of operaciones.lista) {
        // el trabajador solo cobra: un contrato ya cerrado no le sirve
        if (!conFicha && !op.contrato_activo) continue;
        const activa = (filas ?? []).find((f) => f.contrato_id === op.contrato_id);
        const fila: Fila = activa ?? {
          ...(filas?.[0] as EstadoCliente),
          contrato_id: op.contrato_activo ? op.contrato_id : "",
          cliente_id: op.cliente_id,
          cliente: op.cliente,
          dni: null,
          tipo_doc: null,
          placa: op.placa,
          otras_placas: null,
          // contrato ya cerrado: no se sabe el color aquí (no heredar el de filas[0], que es de otro cliente)
          color_vehiculo: null,
          otras_placas_color: null,
          de_andres: false,
          empresa: op.empresa,
          tipo: op.tipo === "prestamo" ? "prestamo" : "vehiculo",
          sin_contrato: !op.contrato_activo,
          cerrado: !op.contrato_activo,
          sin_estado: true,
          de_elvis: (filas ?? []).some((f) => f.cliente_id === op.cliente_id && !!f.de_elvis),
        };
        r.push({ fila, op });
      }
    }
    return r;
  }, [texto, indice, buscaOperacion, operaciones, filas, conFicha]);
  const buscandoOperacion = buscaOperacion && operaciones?.texto !== texto;

  const ir = (href: string) => {
    setAbierto(false);
    router.push(href);
  };
  const cobrar = (e: Fila) => {
    if (deRuta) return;
    if (e.sin_contrato) ir(`/clientes/ficha?id=${e.cliente_id}`);
    else ir(`/pagos/nuevo?contrato=${e.contrato_id}`);
  };
  // el cajero no entra a la ficha: tocar al cliente lleva a cobrarle; el cobrador de calle solo lo ve
  const ficha = (e: Fila) => (conFicha ? ir(`/clientes/ficha?id=${e.cliente_id}`) : cobrar(e));

  const cerrar = () => setAbierto(false);

  const teclas = (ev: KeyboardEvent<HTMLInputElement>) => {
    if (ev.key === "Escape") {
      // Esc lo cierra la página misma: algunos navegadores no cierran el <dialog> cuando el foco está en el campo
      ev.preventDefault();
      cerrar();
      return;
    }
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      const paso = ev.key === "ArrowDown" ? 1 : -1;
      setMarcado((m) => (resultados.length ? (m + paso + resultados.length) % resultados.length : 0));
    } else if (ev.key === "Enter" && resultados[marcado]) {
      ev.preventDefault();
      if (ev.altKey) cobrar(resultados[marcado].fila);
      else ficha(resultados[marcado].fila);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={abrir}
        className="flex min-h-11 items-center gap-3 rounded-xl border border-borde bg-superficie px-3 text-left text-tenue hover:border-marca sm:w-full sm:max-w-md"
        aria-keyshortcuts="Control+K /"
        aria-label="Buscar cliente, DNI, placa o N.º de operación"
      >
        <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
          <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M21 21l-4.3-4.3" />
        </svg>
        <span className="hidden flex-1 truncate sm:inline">Buscar cliente, DNI, placa o N.º de operación</span>
        <kbd className="hidden rounded-md border border-borde bg-fondo px-1.5 font-sans text-xs font-semibold sm:inline">Ctrl K</kbd>
      </button>

      <dialog
        ref={dialogo}
        aria-label="Búsqueda rápida"
        onClose={cerrar}
        onCancel={(ev) => {
          ev.preventDefault();
          cerrar();
        }}
        // tocar fuera de la ventanita (en el fondo oscuro) la cierra
        onClick={(ev) => {
          if (ev.target === ev.currentTarget) cerrar();
        }}
        className="mx-auto mt-[10vh] w-[min(40rem,calc(100%-2rem))] max-w-none rounded-2xl bg-superficie p-0 text-tinta shadow-2xl backdrop:bg-tinta/40"
      >
        {abierto && (
          <div className="flex max-h-[75dvh] flex-col">
            <div className="flex items-center gap-3 border-b border-borde px-4">
              <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-tenue" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
                <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M21 21l-4.3-4.3" />
              </svg>
              <input
                // el buscador se abre para escribir de inmediato
                autoFocus
                value={texto}
                onChange={(e) => {
                  setTexto(e.target.value);
                  setMarcado(0);
                }}
                onKeyDown={teclas}
                placeholder="Nombre, DNI, placa o N.º de operación"
                aria-label="Nombre, DNI, placa o N.º de operación"
                aria-controls="resultados-busqueda"
                className="min-h-14 flex-1 bg-transparent text-lg outline-none focus-visible:outline-none"
              />
              <button
                type="button"
                onClick={cerrar}
                aria-label="Cerrar la búsqueda"
                title="Cerrar (Esc)"
                className="grid size-10 shrink-0 place-items-center rounded-lg text-tenue hover:bg-fondo hover:text-tinta"
              >
                <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>

            <ul id="resultados-busqueda" className="overflow-y-auto p-2" aria-label="Resultados">
              {filas === null && <li className="p-4 text-center text-tenue">Cargando clientes…</li>}
              {filas !== null && texto && resultados.length === 0 && (
                <li className="p-4 text-center text-tenue">
                  {buscandoOperacion ? "Buscando también por N.º de operación…" : `Ningún cliente coincide con «${texto}».`}
                </li>
              )}
              {filas !== null && !texto && (
                <li className="p-4 text-center text-sm text-tenue">
                  {conFicha ? (
                    <>
                      Escribe nombre, DNI, placa o <b>N.º de operación</b>. <b>Enter</b> abre la ficha · <b>Alt + Enter</b> registra un pago.
                    </>
                  ) : deRuta ? (
                    <>
                      Escribe nombre, placa o <b>N.º de operación</b> para ver a quién buscar. La deuda está en <b>¿Quién no paga?</b>
                    </>
                  ) : (
                    <>
                      Escribe nombre, DNI, placa o <b>N.º de operación</b>. <b>Enter</b> registra un pago.
                    </>
                  )}
                </li>
              )}
              {resultados.map(({ fila: e, op }, i) => (
                <li key={op ? `op-${i}-${op.contrato_id}` : e.contrato_id || `cli-${e.cliente_id}`}>
                  <div
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${i === marcado ? "bg-marca-suave" : ""}`}
                    onMouseEnter={() => setMarcado(i)}
                  >
                    <button type="button" onClick={() => ficha(e)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                      {/* un préstamo de dinero no tiene placa: se rotula PRÉSTAMO, igual que en clientes y morosos */}
                      {e.tipo === "prestamo" ? (
                        <span className="shrink-0 rounded-full bg-marca-suave px-2 py-0.5 text-xs font-bold whitespace-nowrap text-marca-oscura">PRÉSTAMO</span>
                      ) : (
                        <Placa placa={e.placa} tramite={!e.sin_contrato && !e.placa} tamano="chico" color={e.color_vehiculo} />
                      )}
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{nombreConElvis(e.cliente, e.de_elvis, e.de_andres)}</span>
                        {/* el trabajador ve solo nombre, placa y empresa (sin documento ni semáforo), igual que en Registrar pago */}
                        <span className="block truncate text-sm text-tenue">
                          {conFicha ? [textoDocumento(e.dni, e.tipo_doc), e.empresa].filter(Boolean).join(" · ") : e.empresa}
                        </span>
                        {/* por qué salió: el pago con ese n.º de operación registrado a su nombre */}
                        {op && (
                          <span className="num mt-0.5 block truncate text-sm font-semibold text-marca-oscura">
                            🔎 Op. {op.nro_operacion} · {formatoSoles(op.monto)} · {formatoFecha(op.fecha_pago)}
                            {op.anulado && <span className="text-rojo"> · pago anulado</span>}
                          </span>
                        )}
                      </span>
                    </button>
                    {e.cerrado ? (
                      <span className="shrink-0 rounded-full bg-fondo px-2.5 py-1 text-xs font-bold text-tenue">Contrato cerrado</span>
                    ) : e.sin_contrato ? (
                      <span className="shrink-0 rounded-full bg-amarillo-suave px-2.5 py-1 text-xs font-bold text-amarillo">Sin contrato</span>
                    ) : (
                      conFicha && !e.sin_estado && <EtiquetaSemaforo color={e.color} semanas={e.semanas_atraso} frecuencia={e.frecuencia} />
                    )}
                    <button type="button" hidden={e.sin_contrato || deRuta} onClick={() => cobrar(e)} className="min-h-10 shrink-0 rounded-lg bg-marca px-3 text-sm font-semibold text-white hover:bg-marca-oscura">
                      Cobrar
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </dialog>
    </>
  );
}
