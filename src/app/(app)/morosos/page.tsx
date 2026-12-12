"use client";
import Link from "next/link";
import { enlaceRuta } from "@/lib/mapa";
import { useEffect, useMemo, useState } from "react";
import { useSesion } from "@/components/layout/Sesion";
import { filtrarPorEmpresa, useEmpresa, EMPRESA_PRESTAMOS } from "@/components/layout/empresa";
import { Aviso, Boton, clasesBoton, COLOR_HEX, Cargando, EtiquetaSemaforo, Tabla, TituloPagina, formatoFecha, formatoSoles, hoyLima, textoDocumento, useCarga, type Columna, Placa, OtrasPlacas } from "@/components/ui";
import { atrasoDetalle, copiarTexto, descargarExcel, enlaceWhatsApp, mensajeRecordatorio, textoWhatsApp } from "@/lib/exportar";
import type { Color, Moroso } from "@/types/database";

export default function PaginaMorosos() {
  const { datos, empresas, esAdmin } = useSesion();
  const empresa = useEmpresa();
  const [color, setColor] = useState<Color | "" | "inmovilizar">("");
  // el aviso del menú llega con ?filtro=inmovilizar
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("filtro") === "inmovilizar") setColor("inmovilizar");
  }, []);
  const [aviso, setAviso] = useState<string | null>(null);
  const { datos: morosos, cargando, error, recargar } = useCarga(() => datos.morosos(), [datos]);

  // Al tocar "Enviar WhatsApp" se marca al cliente como contactado (con fecha y hora) para saber a quién ya se le escribió.
  // Si no se pudo guardar, se avisa: antes fallaba en silencio y parecía que no se registraba.
  const [errorMarca, setErrorMarca] = useState<string | null>(null);
  const marcarEnviado = (contratoId: string) => {
    setErrorMarca(null);
    datos
      .marcarRecordatorio(contratoId)
      .then(recargar)
      .catch((e: unknown) => setErrorMarca(`No se pudo registrar el envío del WhatsApp. ${e instanceof Error ? e.message : ""}`.trim()));
  };
  // "hoy a las 9:35 p. m.", "ayer a las 8:10 a. m." o "el 30/11/2026 a las 10:54 p. m." (hora de Lima).
  const textoEnviado = (iso: string) => {
    const fecha = new Date(iso);
    const dia = fecha.toLocaleDateString("en-CA", { timeZone: "America/Lima" });
    const hora = fecha.toLocaleTimeString("es-PE", { timeZone: "America/Lima", hour: "numeric", minute: "2-digit", hour12: true });
    const hoy = hoyLima();
    const ayer = new Date(Date.parse(hoy) - 86400000).toISOString().slice(0, 10);
    const cuando = dia === hoy ? "hoy" : dia === ayer ? "ayer" : `el ${dia.split("-").reverse().join("/")}`;
    return `${cuando} a las ${hora}`;
  };

  const lista = useMemo(() => filtrarPorEmpresa(morosos ?? [], empresa).filter((m) => !color || (color === "inmovilizar" ? m.inmovilizar : m.color === color)), [morosos, empresa, color]);
  const paraInmovilizar = useMemo(() => filtrarPorEmpresa(morosos ?? [], empresa).filter((m) => m.inmovilizar).length, [morosos, empresa]);
  const total = lista.reduce((s, m) => s + m.deuda, 0);
  const nombreEmpresa = empresa === EMPRESA_PRESTAMOS ? "Préstamos" : empresa ? (empresas.find((e) => e.id === empresa)?.nombre ?? "") : "Todas las empresas";
  const titulo = `¿Quién no paga? · ${nombreEmpresa} · ${formatoFecha(hoyLima())}`;

  const copiar = async () => {
    const ok = await copiarTexto(textoWhatsApp(lista, titulo));
    setAviso(ok ? "Lista copiada. Pégala en WhatsApp." : "No se pudo copiar. Mantén presionado para copiar manualmente.");
  };

  const excel = () =>
    descargarExcel(`morosos_${hoyLima()}`, [
      {
        nombre: "Morosos",
        columnas: ["Placa", "Otras placas", "Cliente", "Documento", "Celular", "Celular 2", "Empresa", "Atraso", "Color", "Inmovilizar", "Debe desde", "Cuota", "Deuda", "Último pago"],
        filas: lista.map((m) => [m.placa, m.otras_placas ?? "", m.cliente, m.dni ? textoDocumento(m.dni, m.tipo_doc) : "", m.celular, m.celular2 ?? "", m.empresa, atrasoDetalle(m), m.color, m.inmovilizar ? "Sí" : "No", formatoFecha(m.vencida_desde), m.cuota, m.deuda, formatoFecha(m.ultimo_pago)]),
      },
    ]);

  const columnas: Columna<Moroso>[] = [
    {
      clave: "placa",
      titulo: "Placa",
      celda: (m) =>
        m.tipo === "prestamo" ? (
          <span className="rounded-full bg-marca-suave px-2 py-0.5 text-xs font-bold whitespace-nowrap text-marca-oscura">PRÉSTAMO</span>
        ) : (
          <span className="flex flex-col items-start gap-1">
            <Placa placa={m.placa} tramite={!m.placa} />
            <OtrasPlacas placas={m.otras_placas} />
          </span>
        ),
      ocultarEnMovil: true,
    },
    {
      clave: "cliente",
      titulo: "Cliente",
      celda: (m) => (
        <span className="flex flex-col">
          {esAdmin ? (
            <Link href={`/clientes/ficha?id=${m.cliente_id}`} className="font-semibold hover:text-marca hover:underline" onClick={(e) => e.stopPropagation()}>
              {m.cliente}
            </Link>
          ) : (
            <span className="font-semibold">{m.cliente}</span>
          )}
          {m.direccion && <span className="text-sm text-tenue">{m.direccion}</span>}
        </span>
      ),
    },
    {
      clave: "mapa",
      titulo: "Ubicación",
      celda: (m) => {
        const ruta = enlaceRuta(m.ubicacion, m.direccion);
        return ruta ? (
          <a href={ruta} target="_blank" rel="noopener noreferrer" className={`${clasesBoton("secundario", "chico")} whitespace-nowrap`}>
            📍 Cómo llegar
          </a>
        ) : (
          "—"
        );
      },
    },
    {
      clave: "celular",
      titulo: "Celular",
      celda: (m) => {
        const numeros = [m.celular, m.celular2].filter((x): x is string => !!x);
        if (!numeros.length) return "—";
        const texto = mensajeRecordatorio(m);
        return (
          <span className="flex flex-col gap-2">
            {numeros.map((n) => (
              <span key={n} className="inline-flex items-center gap-3">
                <a href={`tel:${n}`} className="num font-semibold text-marca underline">
                  {n}
                </a>
                <a
                  href={enlaceWhatsApp(texto, n)}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => marcarEnviado(m.contrato_id)}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-verde px-3 text-sm font-semibold whitespace-nowrap text-white shadow-sm transition select-none hover:brightness-95"
                >
                  💬 Enviar WhatsApp
                </a>
              </span>
            ))}
            {m.recordatorio_en && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-verde" title={`Se le envió un recordatorio por WhatsApp ${textoEnviado(m.recordatorio_en)}`}>
                ✓ WhatsApp enviado {textoEnviado(m.recordatorio_en)}
              </span>
            )}
          </span>
        );
      },
    },
    {
      clave: "atraso",
      titulo: "Atraso",
      celda: (m) => (
        <span className="flex flex-col items-start gap-1">
          <EtiquetaSemaforo color={m.color} semanas={m.semanas_atraso} frecuencia={m.frecuencia} texto={atrasoDetalle(m)} />
          {m.inmovilizar && (
            <span className="rounded-lg bg-rojo px-2 py-0.5 text-xs font-bold whitespace-nowrap text-white" title={`Debe desde el ${formatoFecha(m.vencida_desde)}`}>
              🚫 Inmovilizar
            </span>
          )}
        </span>
      ),
    },
    { clave: "deuda", titulo: "Deuda", numero: true, celda: (m) => <span className="font-bold">{formatoSoles(m.deuda)}</span>, ocultarEnMovil: true },
    { clave: "ultimo", titulo: "Último pago", celda: (m) => formatoFecha(m.ultimo_pago) },
    { clave: "empresa", titulo: "Empresa", celda: (m) => m.empresa, ocultarEnMovil: true },
  ];

  const filtros: { valor: Color | "" | "inmovilizar"; texto: string }[] = [
    { valor: "", texto: "Todos" },
    { valor: "amarillo", texto: "🟡 1 a 3 semanas" },
    { valor: "rojo", texto: "🔴 4 o más" },
    { valor: "inmovilizar", texto: `🚫 Inmovilizar (${paraInmovilizar})` },
  ];

  return (
    <>
      <TituloPagina
        titulo="¿Quién no paga?"
        sub={morosos ? `${lista.length} clientes con atraso · deben ${formatoSoles(total)}` : undefined}
        accion={
          <>
            <Boton variante="secundario" onClick={excel} disabled={!lista.length}>
              Descargar Excel
            </Boton>
            <Boton onClick={copiar} disabled={!lista.length}>
              Copiar para WhatsApp
            </Boton>
          </>
        }
      />
      <div className="mb-4 flex gap-2 overflow-x-auto" role="group" aria-label="Filtrar por color">
        {filtros.map((f) => (
          <button
            key={f.valor || "todos"}
            onClick={() => setColor(f.valor)}
            aria-pressed={color === f.valor}
            className={`min-h-12 rounded-xl border px-4 font-semibold whitespace-nowrap ${color === f.valor ? "border-tinta bg-tinta text-white" : "border-borde bg-superficie"}`}
          >
            {f.texto}
          </button>
        ))}
      </div>
      {aviso && (
        <div className="mb-3">
          <Aviso tipo="exito" alCerrar={() => setAviso(null)}>
            {aviso}
          </Aviso>
        </div>
      )}
      {errorMarca && (
        <div className="mb-3">
          <Aviso tipo="error" alCerrar={() => setErrorMarca(null)}>
            {errorMarca}
          </Aviso>
        </div>
      )}
      {error && <Aviso tipo="error">{error}</Aviso>}
      {cargando && !morosos ? (
        <Cargando />
      ) : (
        <Tabla
          columnas={columnas}
          filas={lista}
          claveFila={(m) => m.contrato_id}
          acento={(m) => COLOR_HEX[m.color]}
          tituloMovil={(m) => (
            <span className="flex items-center justify-between gap-2">
              <span>
                {m.tipo === "prestamo" ? (
                  <span className="rounded-full bg-marca-suave px-2 py-0.5 text-xs font-bold text-marca-oscura">PRÉSTAMO</span>
                ) : (
                  <>
                    <Placa placa={m.placa} tramite={!m.placa} tamano="chico" /> <OtrasPlacas placas={m.otras_placas} />
                  </>
                )}{" "}
                · {m.cliente}
              </span>
              <span className="num text-rojo">{formatoSoles(m.deuda)}</span>
            </span>
          )}
          vacio="Nadie tiene atraso. 🎉"
        />
      )}
    </>
  );
}
