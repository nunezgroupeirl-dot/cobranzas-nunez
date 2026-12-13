import { formatoSoles } from "@/components/ui";
import type { CobranzaSemana, ResumenEmpresa } from "@/types/database";
import { rangoSemana } from "./semanas";

interface Props {
  semana: string;
  filas: CobranzaSemana[];
  empresas: Pick<ResumenEmpresa, "empresa_id" | "empresa">[];
  /** es la semana de hoy (todavía no termina) */
  enCurso: boolean;
}

const contratos = (n: number) => (n === 1 ? "1 contrato" : `${n} contratos`);

/**
 * Lo que pasó en la semana elegida del gráfico, explicado: lo que tocaba cobrar (y de cuántos contratos),
 * lo que entró, el porcentaje, lo que faltó y el detalle por empresa.
 */
export function DetalleSemana({ semana, filas, empresas, enCurso }: Props) {
  const nombre = new Map(empresas.map((e) => [e.empresa_id, e.empresa]));
  const deLaSemana = filas.filter((f) => f.semana === semana && nombre.has(f.empresa_id));
  const suma = (k: "cobrado" | "esperado" | "contratos" | "nuevos") => deLaSemana.reduce((t, f) => t + f[k], 0);
  const cobrado = suma("cobrado");
  const esperado = suma("esperado");
  const conCuota = suma("contratos");
  const nuevos = suma("nuevos");
  const diferencia = esperado - cobrado;
  const pct = esperado > 0 ? Math.round((cobrado / esperado) * 100) : null;

  return (
    <div aria-live="polite" className="flex flex-col gap-3 rounded-xl bg-fondo p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">Semana del {rangoSemana(semana)}</p>
        {enCurso && <span className="rounded-full bg-amarillo-suave px-2 py-0.5 text-xs font-semibold text-amarillo">En curso</span>}
      </div>

      {esperado === 0 ? (
        <p className="text-sm">
          {cobrado > 0 ? (
            <>
              Esta semana no vencía ninguna cuota. Entró <b className="num">{formatoSoles(cobrado)}</b>: son adelantos o pagos de cuotas de otras semanas.
            </>
          ) : (
            "Esta semana no vencía ninguna cuota ni entró ningún pago: los contratos todavía no empezaban a pagar."
          )}
        </p>
      ) : (
        <>
          <dl className="grid gap-2 text-sm">
            <div>
              <dt className="text-tenue">Tocaba cobrar</dt>
              <dd className="num text-lg font-bold">{formatoSoles(esperado)}</dd>
              <dd className="text-xs text-tenue">
                Cuotas que vencían esta semana: {contratos(conCuota)}
                {nuevos > 0 && ` (${nuevos} ${nuevos === 1 ? "pagaba" : "pagaban"} su primera cuota)`}.
              </dd>
            </div>
            <div>
              <dt className="text-tenue">Entró</dt>
              <dd className="num text-lg font-bold text-marca-oscura">{formatoSoles(cobrado)}</dd>
              <dd className="text-xs text-tenue">Todos los pagos registrados con fecha de esta semana.</dd>
            </div>
          </dl>

          <div className="rounded-lg bg-superficie p-3">
            <p className="text-sm">
              Se cobró el <b className="num text-base">{pct}%</b> de lo que tocaba.
            </p>
            {diferencia > 0 ? (
              <p className="num mt-1 text-sm font-semibold text-rojo">Faltó {formatoSoles(diferencia)}</p>
            ) : (
              diferencia < 0 && <p className="num mt-1 text-sm font-semibold text-verde">Entró {formatoSoles(-diferencia)} más de lo que tocaba</p>
            )}
            <p className="mt-1 text-xs text-tenue">
              {diferencia > 0
                ? "Es lo que tocaba menos lo que entró: cuotas de esta semana que aún no se pagan o no se han registrado."
                : "Entraron adelantos o pagos de cuotas atrasadas de semanas anteriores."}
            </p>
          </div>

          {enCurso && (
            <p className="text-xs text-tenue">
              ⏳ La semana todavía no termina: el porcentaje sube con los pagos de hoy y con los que se registren después con fecha de esta semana.
            </p>
          )}
        </>
      )}

      <p className="text-xs text-tenue">
        Ojo: lo que entra en una semana incluye pagos atrasados y adelantos, no solo las cuotas de esa semana. Por eso un cliente que paga tarde suma en la
        semana en que pagó.
      </p>

      <div className="border-t border-borde pt-3">
        <p className="mb-2 text-xs font-semibold text-tenue">Por empresa · entró de lo que tocaba</p>
        <ul className="flex flex-col gap-2.5">
          {deLaSemana.map((f) => {
            const avance = f.esperado > 0 ? Math.min(100, (f.cobrado / f.esperado) * 100) : 0;
            return (
              <li key={f.empresa_id}>
                <p className="flex justify-between gap-2 text-sm">
                  <span className="truncate">{nombre.get(f.empresa_id)}</span>
                  <span className="num shrink-0 font-semibold">{f.esperado > 0 ? `${Math.round((f.cobrado / f.esperado) * 100)}%` : "—"}</span>
                </p>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-superficie">
                  <div className="h-full rounded-full bg-marca" style={{ width: `${avance}%` }} />
                </div>
                <p className="num mt-0.5 text-xs text-tenue">
                  {formatoSoles(f.cobrado)} de {formatoSoles(f.esperado)}
                </p>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
