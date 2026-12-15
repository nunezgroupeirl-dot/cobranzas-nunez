"use client";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { useSesion } from "@/components/layout/Sesion";
import {
  AreaTexto,
  Aviso,
  Boton,
  Campo,
  DOCUMENTOS,
  Modal,
  OpcionesBoton,
  Placa,
  Selector,
  TIPOS_DOC,
  Tarjeta,
  esDocumentoValido,
  fechaLima,
  formatoFecha,
  formatoSoles,
  limpiarDocumento,
  mensajeDeError,
  textoDocumento,
  useCarga,
} from "@/components/ui";
import { claveBusqueda, coincide, nombreConElvis, normalizar } from "@/lib/texto";
import type { Cliente, Contrato, Moto, TipoDoc } from "@/types/database";

const MAXIMO = 8;

interface Props {
  contrato: Contrato;
  cliente: Cliente;
  moto?: Moto;
  /** lo que falta pagar del contrato (pasa tal cual a la nueva persona) */
  saldo: number;
}

/**
 * Traspaso (solo el señor Andrés): el cliente le pasa su vehículo a otra persona CON la deuda y el cronograma.
 * Es el mismo contrato (mismas cuotas y pagos) a nombre de la nueva persona, que puede estar registrada o no.
 * El contrato queda por llenar y firmar de nuevo; el firmado del anterior se queda en los documentos del anterior.
 */
export function TraspasarVehiculo({ contrato, cliente, moto, saldo }: Props) {
  const { datos } = useSesion();
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [modo, setModo] = useState<"registrado" | "nuevo">("registrado");
  const [busqueda, setBusqueda] = useState("");
  const [elegido, setElegido] = useState<Cliente | null>(null);
  const [nombres, setNombres] = useState("");
  const [tipoDoc, setTipoDoc] = useState<TipoDoc>("DNI");
  const [documento, setDocumento] = useState("");
  const [celular, setCelular] = useState("");
  const [direccion, setDireccion] = useState("");
  const [motivo, setMotivo] = useState("");
  const [acepto, setAcepto] = useState(false);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  // si la persona nueva ya se registró y el traspaso falló, al reintentar no se vuelve a registrar
  const creado = useRef<Cliente | null>(null);

  const { datos: clientes } = useCarga(async () => (abierto ? datos.clientes() : []), [datos, abierto]);
  const candidatos = useMemo(() => (clientes ?? []).filter((c) => !c.archivado && c.id !== cliente.id), [clientes, cliente.id]);
  const resultados = useMemo(() => {
    const q = normalizar(busqueda);
    if (!q) return [];
    return candidatos.filter((c) => coincide(claveBusqueda(nombreConElvis(c.nombres, c.de_elvis), c.dni, c.celular), q)).slice(0, MAXIMO);
  }, [candidatos, busqueda]);

  const destino = modo === "registrado" ? elegido?.nombres : nombres.trim();

  const cerrar = () => {
    if (guardando) return;
    setAbierto(false);
    setError(null);
  };

  const traspasar = async () => {
    const e: Record<string, string> = {};
    const doc = limpiarDocumento(documento, tipoDoc);
    if (modo === "registrado" && !elegido) e.persona = "Busca y elige a la persona que recibe el vehículo.";
    if (modo === "nuevo") {
      if (nombres.trim().length < 3) e.nombres = "Escribe los nombres y apellidos completos.";
      if (!esDocumentoValido(doc, tipoDoc)) e.documento = DOCUMENTOS[tipoDoc].ayuda;
      else if (!creado.current && candidatos.some((c) => c.dni === doc))
        e.documento = "Ya hay un cliente con ese documento: búscalo en «Ya es cliente».";
    }
    if (motivo.trim().length < 3) e.motivo = "Escribe el motivo del traspaso.";
    if (!acepto) e.acepto = "Confirma que el contrato se firmará de nuevo.";
    setErrores(e);
    if (Object.keys(e).length) return;

    setGuardando(true);
    setError(null);
    try {
      let nuevo = modo === "registrado" ? elegido : creado.current;
      if (!nuevo) {
        nuevo = await datos.guardarCliente({
          empresa_id: contrato.empresa_id,
          nombres: nombres.trim(),
          dni: doc,
          tipo_doc: tipoDoc,
          celular: celular.trim() || null,
          direccion: direccion.trim() || null,
          referencia: null,
        });
        creado.current = nuevo;
      }
      if (!nuevo) return;
      await datos.traspasarContrato(contrato.id, nuevo.id, motivo.trim());
      router.push(`/clientes/ficha?id=${nuevo.id}&contrato=${contrato.id}`);
    } catch (err) {
      setError(mensajeDeError(err));
      setGuardando(false);
    }
  };

  return (
    <>
      <section aria-label="Traspasar el vehículo" className="mt-4 flex flex-col gap-3 rounded-2xl border border-borde bg-superficie p-4 sm:flex-row sm:items-center">
        <div className="flex-1">
          <p className="font-bold">🔁 ¿{cliente.nombres.split(" ")[0]} le pasa este vehículo a otra persona?</p>
          <p className="text-sm text-tenue">
            Se traspasa con su deuda y su cronograma: la nueva persona sigue pagando las mismas cuotas. El contrato se firma de nuevo.
          </p>
        </div>
        <Boton variante="secundario" onClick={() => setAbierto(true)}>
          Traspasar a otra persona
        </Boton>
      </section>

      <Modal
        abierto={abierto}
        titulo="Traspasar el vehículo a otra persona"
        alCerrar={cerrar}
        ancho="grande"
        pie={
          <div className="flex flex-wrap justify-end gap-2">
            <Boton variante="fantasma" onClick={cerrar} disabled={guardando}>
              Cancelar
            </Boton>
            <Boton onClick={traspasar} cargando={guardando}>
              Traspasar{destino ? ` a ${destino.split(" ")[0]}` : ""}
            </Boton>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          {/* qué se traspasa */}
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-fondo p-3">
            <Placa placa={moto?.placa} tramite={!moto?.placa} color={moto?.color} />
            <div className="min-w-0 flex-1 text-sm">
              <p>
                De <b>{cliente.nombres}</b>
              </p>
              <p className="text-tenue">
                {moto ? [moto.marca, moto.modelo, moto.color].filter(Boolean).join(" · ") : ""} · cuota {formatoSoles(contrato.monto_cuota)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-tenue">Falta pagar</p>
              <p className="num font-bold text-marca">{formatoSoles(saldo)}</p>
            </div>
          </div>

          <OpcionesBoton
            etiqueta="¿A quién se lo pasa?"
            opciones={[
              { valor: "registrado", texto: "Ya es cliente" },
              { valor: "nuevo", texto: "Persona nueva" },
            ]}
            valor={modo}
            alCambiar={(v) => {
              setModo(v as "registrado" | "nuevo");
              setErrores({});
            }}
            obligatorio
          />

          {modo === "registrado" ? (
            <div className="flex flex-col gap-2">
              {elegido ? (
                <div className="flex items-center gap-3 rounded-xl border-2 border-marca bg-marca-suave p-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">{nombreConElvis(elegido.nombres, elegido.de_elvis)}</p>
                    <p className="text-sm text-tenue">{textoDocumento(elegido.dni, elegido.tipo_doc)}</p>
                  </div>
                  <Boton variante="fantasma" tamano="chico" onClick={() => setElegido(null)}>
                    Cambiar
                  </Boton>
                </div>
              ) : (
                <>
                  <Campo
                    etiqueta="Buscar a la persona"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    placeholder="Nombre, DNI o celular"
                    error={errores.persona}
                    obligatorio
                    autoComplete="off"
                  />
                  {clientes === null && <p className="text-sm text-tenue">Cargando clientes…</p>}
                  {busqueda && clientes !== null && resultados.length === 0 && (
                    <p className="text-sm text-tenue">
                      Nadie coincide. Si no está registrada, elige <b>Persona nueva</b>.
                    </p>
                  )}
                  <ul className="flex flex-col gap-1">
                    {resultados.map((c) => (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setElegido(c);
                            setErrores((x) => ({ ...x, persona: "" }));
                          }}
                          className="flex w-full flex-col rounded-xl px-3 py-2 text-left hover:bg-fondo"
                        >
                          <span className="font-semibold">{nombreConElvis(c.nombres, c.de_elvis)}</span>
                          <span className="text-sm text-tenue">{textoDocumento(c.dni, c.tipo_doc)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Campo etiqueta="Nombres y apellidos" value={nombres} onChange={(e) => setNombres(e.target.value)} error={errores.nombres} obligatorio autoComplete="off" />
              </div>
              <Selector
                etiqueta="Documento"
                opciones={TIPOS_DOC}
                value={tipoDoc}
                onChange={(e) => setTipoDoc(e.target.value as TipoDoc)}
                obligatorio
              />
              <Campo
                etiqueta="N.º de documento"
                value={documento}
                onChange={(e) => setDocumento(limpiarDocumento(e.target.value, tipoDoc))}
                inputMode={DOCUMENTOS[tipoDoc].letras ? "text" : "numeric"}
                maxLength={DOCUMENTOS[tipoDoc].largo}
                error={errores.documento}
                className="num"
                obligatorio
                autoComplete="off"
              />
              <Campo etiqueta="Celular" value={celular} onChange={(e) => setCelular(e.target.value.replace(/\D/g, ""))} inputMode="numeric" maxLength={9} className="num" />
              <Campo etiqueta="Dirección" value={direccion} onChange={(e) => setDireccion(e.target.value)} />
              <p className="text-sm text-tenue sm:col-span-2">Se registra como cliente nuevo. Sus fotos y demás datos se completan después en su ficha.</p>
            </div>
          )}

          <AreaTexto
            etiqueta="Motivo del traspaso"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            maxLength={300}
            rows={2}
            placeholder="Ej.: Le vendió el vehículo a su hermano"
            error={errores.motivo}
            obligatorio
          />

          <label className={`flex items-start gap-2 rounded-xl p-3 text-sm ${errores.acepto ? "bg-rojo-suave" : "bg-amarillo-suave"}`}>
            <input type="checkbox" checked={acepto} onChange={(e) => setAcepto(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-marca" />
            <span>
              Entiendo que el vehículo, su deuda de <b className="num">{formatoSoles(saldo)}</b> y su cronograma pasan a{" "}
              <b>{destino || "la nueva persona"}</b>, y que el contrato queda <b>por llenar y firmar de nuevo</b> con sus datos. El contrato firmado de{" "}
              {cliente.nombres.split(" ")[0]} se queda en sus documentos.
            </span>
          </label>
          {errores.acepto && <p className="-mt-2 text-sm font-semibold text-rojo">{errores.acepto}</p>}

          {error && (
            <Aviso tipo="error" alCerrar={() => setError(null)}>
              {error}
            </Aviso>
          )}
        </div>
      </Modal>
    </>
  );
}

/** Historial de traspasos del cliente: los vehículos que pasó a otra persona o que recibió. Solo administradores. */
export function TraspasosCliente({ clienteId }: { clienteId: string }) {
  const { datos } = useSesion();
  const { datos: lista } = useCarga(() => datos.traspasos(clienteId), [datos, clienteId]);
  if (!lista?.length) return null;
  return (
    <Tarjeta className="mt-4" titulo="Traspasos">
      <ul className="flex flex-col gap-2">
        {lista.map((t) => {
          const dio = t.cliente_anterior === clienteId;
          return (
            <li key={t.id} className="rounded-xl border border-borde p-3 text-sm">
              <p className="font-semibold">
                🔁 {formatoFecha(fechaLima(new Date(t.creado_en)))} · {dio ? "Le pasó su vehículo a" : "Recibió el vehículo de"}{" "}
                <b>{dio ? t.nombre_nuevo : t.nombre_anterior}</b>
              </p>
              <p className="text-tenue">
                {t.nombre_anterior} → {t.nombre_nuevo} · faltaba pagar <span className="num">{formatoSoles(t.deuda)}</span>
              </p>
              <p className="text-tenue">Motivo: {t.motivo}</p>
            </li>
          );
        })}
      </ul>
    </Tarjeta>
  );
}
