import { textoColor, tonosColor } from "@/lib/colorVehiculo";

type Tamano = "chico" | "normal" | "grande";

const TAMANOS: Record<Tamano, string> = {
  chico: "text-sm px-1.5 pt-[3px] pb-px",
  normal: "text-base px-2 pt-1 pb-0.5",
  grande: "text-2xl px-3 pt-1.5 pb-1",
};

/**
 * Placa de la moto con forma de placa: así la reconocen los cobradores de un vistazo.
 * Fondo blanco, borde oscuro y franja superior; letra semi condensada.
 * Con `color`, al lado sale el color del vehículo (hay clientes con varias bajaj y en el pago solo dicen el color).
 */
export function Placa({ placa, tramite, tamano = "normal", color }: { placa?: string | null; tramite?: boolean; tamano?: Tamano; color?: string | null }) {
  if (!textoColor(color)) return <SoloPlaca placa={placa} tramite={tramite} tamano={tamano} />;
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-1 align-middle">
      <SoloPlaca placa={placa} tramite={tramite} tamano={tamano} />
      <ColorVehiculo color={color} tamano={tamano} />
    </span>
  );
}

const TAMANOS_COLOR: Record<Tamano, { caja: string; punto: string }> = {
  chico: { caja: "text-xs px-1.5 py-0.5 gap-1", punto: "size-2.5" },
  normal: { caja: "text-sm px-2 py-1 gap-1.5", punto: "size-3" },
  grande: { caja: "text-base px-2.5 py-1 gap-1.5", punto: "size-3.5" },
};

/** Color del vehículo: puntito(s) del tono y el nombre tal como lo escribieron ("Negro y rojo"). */
export function ColorVehiculo({ color, tamano = "normal" }: { color?: string | null; tamano?: Tamano }) {
  const texto = textoColor(color);
  if (!texto) return null;
  const tonos = tonosColor(color);
  const t = TAMANOS_COLOR[tamano];
  return (
    <span
      className={`inline-flex max-w-full items-center rounded-md border border-borde bg-superficie leading-tight font-semibold text-tinta ${t.caja}`}
      title={`Color del vehículo: ${texto}`}
    >
      {tonos.length > 0 && (
        <span className="inline-flex shrink-0 -space-x-1" aria-hidden>
          {tonos.map((tono) => (
            <span key={tono} className={`inline-block rounded-full ring-1 ring-black/30 ${t.punto}`} style={{ backgroundColor: tono }} />
          ))}
        </span>
      )}
      <span className="break-words">
        <span className="sr-only">Color: </span>
        {texto}
      </span>
    </span>
  );
}

function SoloPlaca({ placa, tramite, tamano }: { placa?: string | null; tramite?: boolean; tamano: Tamano }) {
  if (!placa && tramite)
    return (
      <span
        className={`inline-block rounded-[4px] border-[1.5px] border-dashed border-amarillo bg-amarillo-suave font-display leading-none font-bold tracking-[0.04em] whitespace-nowrap text-amarillo uppercase ${TAMANOS[tamano]}`}
        title="La placa aún no sale"
      >
        Placa en trámite
      </span>
    );
  if (!placa) return <span className="text-tenue">—</span>;
  return (
    <span
      className={`num inline-block rounded-[4px] border-[1.5px] border-tinta bg-white font-display leading-none font-bold tracking-[0.06em] whitespace-nowrap text-tinta uppercase shadow-[inset_0_3px_0_var(--color-marca)] ${TAMANOS[tamano]}`}
      aria-label={`Placa ${placa}`}
    >
      {placa}
    </span>
  );
}
