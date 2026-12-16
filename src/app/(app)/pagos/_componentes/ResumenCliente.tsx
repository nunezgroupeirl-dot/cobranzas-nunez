import { EtiquetaSemaforo, Tarjeta, formatoFecha, formatoSoles, nombreCuota, Placa } from "@/components/ui";
import { nombreConElvis } from "@/lib/texto";
import type { EstadoCliente } from "@/types/database";
import { UltimoPago } from "./UltimoPago";

/**
 * En celular y tablet la tarjeta lateral queda al final del formulario: esta franja muestra arriba a quién
 * se le cobra y cuánto es su cuota, para no tener que bajar a verlo. En pantallas grandes no se muestra.
 */
export function ClienteElegidoCompacto({ estado, alCambiar }: { estado: EstadoCliente; alCambiar: () => void }) {
  return (
    <section aria-label="Cliente elegido" className="flex items-center gap-3 rounded-2xl border border-borde bg-superficie px-4 py-3 lg:hidden">
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold">{nombreConElvis(estado.cliente, estado.de_elvis, estado.de_andres)}</p>
        <p className="flex flex-wrap items-center gap-x-1 text-sm text-tenue">
          {estado.tipo === "prestamo" ? <b className="text-marca-oscura">PRÉSTAMO</b> : <Placa placa={estado.placa} tramite={!estado.placa} tamano="chico" color={estado.color_vehiculo} />}
          <span>· {estado.empresa}</span>
        </p>
        <UltimoPago fecha={estado.ultimo_pago} className="mt-1 block" />
        <button type="button" onClick={alCambiar} className="mt-1 text-sm font-semibold text-marca">
          Cambiar cliente
        </button>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-xs text-tenue">{nombreCuota(estado.frecuencia)}</p>
        <p className="num text-xl font-extrabold">{formatoSoles(estado.cuota)}</p>
      </div>
    </section>
  );
}

/** Tarjeta lateral con el cliente elegido y su situación. */
export function ResumenCliente({ estado, esAdmin, alCambiar }: { estado: EstadoCliente; esAdmin: boolean; alCambiar: () => void }) {
  return (
    <Tarjeta>
      <p className="text-sm text-tenue">Cliente</p>
      <p className="text-xl font-extrabold">{nombreConElvis(estado.cliente, estado.de_elvis, estado.de_andres)}</p>
      <p className="text-tenue">
        {estado.tipo === "prestamo" ? <b className="text-marca-oscura">PRÉSTAMO</b> : <Placa placa={estado.placa} tramite={!estado.placa} tamano="chico" color={estado.color_vehiculo} />} · {estado.empresa}
      </p>
      {esAdmin ? (
        <>
          <div className="my-3">
            <EtiquetaSemaforo color={estado.color} semanas={estado.semanas_atraso} frecuencia={estado.frecuencia} grande />
          </div>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <dt className="text-tenue">Deuda vencida</dt>
            <dd className="num text-right font-bold">{formatoSoles(estado.deuda)}</dd>
            <dt className="text-tenue">Cuota</dt>
            <dd className="num text-right font-bold">{formatoSoles(estado.cuota)}</dd>
            <dt className="text-tenue">Próxima</dt>
            <dd className="text-right">{formatoFecha(estado.proxima_cuota)}</dd>
          </dl>
          <UltimoPago fecha={estado.ultimo_pago} className="mt-2 block" />
        </>
      ) : (
        // el trabajador ve cuánto es la cuota y cuándo fue el último pago; no ve el cronograma, la deuda ni el semáforo
        <>
          <dl className="mt-3 flex items-baseline justify-between gap-2 rounded-xl bg-marca-suave px-3 py-2">
            <dt className="text-sm font-semibold">{nombreCuota(estado.frecuencia)}</dt>
            <dd className="num text-2xl font-extrabold">{formatoSoles(estado.cuota)}</dd>
          </dl>
          <UltimoPago fecha={estado.ultimo_pago} className="mt-2 block" />
        </>
      )}
      <button type="button" onClick={alCambiar} className="mt-3 text-sm font-semibold text-marca">
        Cambiar cliente
      </button>
    </Tarjeta>
  );
}
