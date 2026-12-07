import { EtiquetaSemaforo, Tarjeta, formatoFecha, formatoSoles, Placa } from "@/components/ui";
import type { EstadoCliente } from "@/types/database";

/** Tarjeta lateral con el cliente elegido y su situación. */
export function ResumenCliente({ estado, esAdmin, alCambiar }: { estado: EstadoCliente; esAdmin: boolean; alCambiar: () => void }) {
  return (
    <Tarjeta>
      <p className="text-sm text-tenue">Cliente</p>
      <p className="text-xl font-extrabold">{estado.cliente}</p>
      <p className="text-tenue">
        {estado.tipo === "prestamo" ? <b className="text-marca-oscura">PRÉSTAMO</b> : <Placa placa={estado.placa} tramite={!estado.placa} tamano="chico" />} · {estado.empresa}
      </p>
      {/* el cobrador no ve el cronograma ni la deuda: solo cliente, empresa y vehículo */}
      {esAdmin && (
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
        </>
      )}
      <button type="button" onClick={alCambiar} className="mt-3 text-sm font-semibold text-marca">
        Cambiar cliente
      </button>
    </Tarjeta>
  );
}
