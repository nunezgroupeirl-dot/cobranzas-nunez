"use client";
import type { KeyboardEvent } from "react";
import { formatoSoles } from "@/components/ui";
import { etiquetaSemana } from "./semanas";

export interface Semana {
  semana: string; // lunes, AAAA-MM-DD
  cobrado: number;
  esperado: number;
  /** contratos que tenían una cuota esa semana */
  contratos: number;
  /** de esos, cuántos pagaban su primera cuota */
  nuevos: number;
}

interface Props {
  semanas: Semana[];
  elegida: string;
  alElegir: (semana: string) => void;
}

/**
 * Explica por qué la barra clara cambia de una semana a otra: cuántos contratos tenían cuota
 * y cuántos empezaron a pagar. Así nadie piensa que "se cobra cada vez menos" cuando en realidad hay más contratos.
 */
export function Crecimiento({ semanas }: { semanas: Semana[] }) {
  const conCuota = semanas.filter((s) => s.contratos > 0);
  if (conCuota.length < 2) return null;
  const primera = conCuota[0];
  const ultima = conCuota[conCuota.length - 1];
  // solo cuando el cambio se nota (20 % o más); si casi no cambia, no hay nada que explicar
  const sube = ultima.contratos > primera.contratos;
  const [menor, mayor] = sube ? [primera.contratos, ultima.contratos] : [ultima.contratos, primera.contratos];
  if (mayor < menor * 1.2) return null;
  return (
    <div className="mt-3 rounded-xl border border-borde bg-fondo p-3 text-sm">
      <p className="font-semibold">¿Por qué la barra clara {sube ? "sube" : "baja"} cada semana?</p>
      <p className="mt-1 text-tenue">
        {sube
          ? "Porque cada semana hay más contratos pagando: los vehículos se entregaron en fechas distintas y cada contrato empieza a pagar después de su entrega."
          : "Porque hay menos contratos con cuota: algunos ya terminaron de pagar o se cerraron."}{" "}
        Contratos con cuota: <b className="num text-tinta">{conCuota.map((s) => s.contratos).join(" → ")}</b>.
        {ultima.nuevos > 0 && (
          <>
            {" "}
            En la última semana, <b className="num text-tinta">{ultima.nuevos}</b> {ultima.nuevos === 1 ? "contrato pagaba" : "contratos pagaban"} su primera cuota.
          </>
        )}
      </p>
      <p className="mt-1 text-tenue">
        Por eso conviene mirar el <b className="text-tinta">porcentaje</b> y no solo el monto: el monto crece porque hay más contratos, el porcentaje dice qué tan bien se
        está cobrando.
      </p>
    </div>
  );
}

/**
 * Lo que entró contra lo que tocaba cobrar en las últimas semanas. Cada semana es un botón:
 * la columna clara es lo que tocaba cobrar (cuotas que vencían) y la dorada lo que entró (pagos de esa semana).
 * Flechas izquierda/derecha para moverse entre semanas.
 */
export function GraficoSemanas({ semanas, elegida, alElegir }: Props) {
  const tope = Math.max(1, ...semanas.map((s) => Math.max(s.cobrado, s.esperado)));
  const ultima = semanas.length - 1;

  const teclas = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = semanas.findIndex((s) => s.semana === elegida);
    const siguiente = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? ultima : -2;
    if (siguiente === -2 || siguiente < 0 || siguiente > ultima) return;
    e.preventDefault();
    alElegir(semanas[siguiente].semana);
    document.getElementById(`semana-${semanas[siguiente].semana}`)?.focus();
  };

  return (
    <div role="radiogroup" aria-label="Semanas" onKeyDown={teclas} className="grid h-60 items-end gap-1.5 sm:gap-3" style={{ gridTemplateColumns: `repeat(${semanas.length}, minmax(0, 1fr))` }}>
      {semanas.map((s, i) => {
        const activa = s.semana === elegida;
        const pct = s.esperado > 0 ? Math.round((s.cobrado / s.esperado) * 100) : null;
        return (
          <button
            key={s.semana}
            id={`semana-${s.semana}`}
            type="button"
            role="radio"
            aria-checked={activa}
            tabIndex={activa ? 0 : -1}
            onClick={() => alElegir(s.semana)}
            aria-label={
              s.esperado > 0
                ? `Semana del ${etiquetaSemana(s.semana)}: entró ${formatoSoles(s.cobrado)} de ${formatoSoles(s.esperado)} que tocaba cobrar, ${pct}%`
                : `Semana del ${etiquetaSemana(s.semana)}: no vencía ninguna cuota`
            }
            className={`group flex h-full flex-col items-stretch justify-end gap-1.5 rounded-xl px-0.5 pt-2 pb-1 sm:px-1.5 ${activa ? "bg-marca-suave" : "hover:bg-fondo"}`}
          >
            {pct === null ? (
              <span className="text-center text-[11px] leading-tight text-tenue">sin cuotas</span>
            ) : (
              <span className={`num text-center text-xs font-semibold ${activa ? "text-marca-oscura" : "text-tenue"}`}>{pct}%</span>
            )}
            <span className="relative flex-1">
              {/* lo que tocaba cobrar */}
              <span className="absolute inset-x-0 bottom-0 rounded-t-md bg-borde/70" style={{ height: `${(s.esperado / tope) * 100}%` }} />
              {/* lo que entró */}
              <span
                className={`absolute inset-x-[18%] bottom-0 rounded-t-md transition-[height] duration-500 ${activa ? "bg-marca" : "bg-marca/55 group-hover:bg-marca/75"}`}
                style={{ height: `${(s.cobrado / tope) * 100}%` }}
              />
            </span>
            <span className={`text-center text-xs whitespace-nowrap ${activa ? "font-bold text-tinta" : "text-tenue"}`}>{i === ultima ? "Esta sem." : etiquetaSemana(s.semana)}</span>
            {/* cuántos contratos tenían cuota: explica por qué la barra clara crece */}
            <span className="num text-center text-[11px] leading-tight text-tenue" title="Contratos que tenían una cuota esa semana">
              {s.contratos > 0 ? `📄 ${s.contratos}` : "—"}
            </span>
          </button>
        );
      })}
    </div>
  );
}
