import type { Perfil, Rol } from "@/types/database";

export interface ItemMenu {
  href: string;
  texto: string;
  corto: string; // para el menú inferior del celular
  icono: string; // trazo SVG (24x24)
  roles: Rol[];
  enCelular: boolean; // aparece en la barra inferior
  /** solo para el cajero de oficina (además del dueño) */
  soloOficina?: boolean;
  /** solo el dueño (Andrés); otro administrador no lo ve */
  soloDueno?: boolean;
  /** solo el cajero de oficina (el cobrador de ruta no lo ve) */
  soloCajero?: boolean;
  /** el cobrador de calle (ruta) no lo ve: él no registra pagos */
  noRuta?: boolean;
}

const TODOS: Rol[] = ["administrador", "cobrador"];
const ADMIN: Rol[] = ["administrador"];

export const MENU: ItemMenu[] = [
  { href: "/clientes", texto: "Clientes", corto: "Clientes", icono: "M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M22 19v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8", roles: TODOS, enCelular: true, soloOficina: true },
  { href: "/pendientes", texto: "Datos pendientes", corto: "Pendientes", icono: "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2M12 11v3M12 17h.01", roles: ADMIN, enCelular: false },
  { href: "/pagos/nuevo", texto: "Registrar pago", corto: "Pagar", icono: "M12 5v14M5 12h14", roles: TODOS, enCelular: true, noRuta: true },
  { href: "/prestamos/nuevo", texto: "Nuevo préstamo", corto: "Préstamo", icono: "M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6", roles: ADMIN, enCelular: false },
  { href: "/morosos", texto: "¿Quién no paga?", corto: "Morosos", icono: "M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0", roles: TODOS, enCelular: true },
  { href: "/contratos/llenar", texto: "Contratos por llenar", corto: "Contratos", icono: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5", roles: ["cobrador"], enCelular: true, soloCajero: true },
  { href: "/contratos", texto: "Vehículos y contratos", corto: "Contratos", icono: "M5 17a2 2 0 1 0 0-4 2 2 0 0 0 0 4M19 17a2 2 0 1 0 0-4 2 2 0 0 0 0 4M7 15h8l2-5h-4l-2-3H8M14 10l-3 5", roles: ADMIN, enCelular: true },
  { href: "/pagos", texto: "Historial de pagos", corto: "Historial", icono: "M3 6h18v12H3zM3 10h18M7 15h3", roles: ADMIN, enCelular: false },
  { href: "/panel", texto: "Panel del dueño", corto: "Panel", icono: "M4 20V10M10 20V4M16 20v-7M22 20H2", roles: ADMIN, enCelular: true, soloDueno: true },
  { href: "/reportes", texto: "Reportes", corto: "Reportes", icono: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M9 15l3 3 3-3M12 11v7", roles: ADMIN, enCelular: false },
  { href: "/historico", texto: "Histórico", corto: "Histórico", icono: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2", roles: ADMIN, enCelular: false },
  { href: "/archivados", texto: "Archivados", corto: "Archivados", icono: "M3 4h18v4H3zM5 8v12h14V8M10 12h4", roles: ADMIN, enCelular: false },
  { href: "/auditoria", texto: "Auditoría", corto: "Auditoría", icono: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4", roles: ADMIN, enCelular: false },
  { href: "/usuarios", texto: "Usuarios", corto: "Usuarios", icono: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21v-1a6 6 0 0 1 12 0v1M19 8v6M22 11h-6", roles: ADMIN, enCelular: false, soloDueno: true },
  { href: "/configuracion", texto: "Configuración", corto: "Ajustes", icono: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z", roles: ADMIN, enCelular: false, soloDueno: true },
];

type QuienEs = Pick<Perfil, "rol" | "puesto" | "es_dueno">;

const esDueno = (p: QuienEs) => p.rol === "administrador" && p.es_dueno === true;

/**
 * Solo los administradores ven la lista de clientes y su ficha (cronograma, fotos y documentos).
 * El cajero de oficina y el cobrador de ruta eligen al cliente en "Registrar pago", donde ven solo
 * nombre, placa (o "Placa en trámite" o "Préstamo") y empresa. Pedido del dueño (diciembre 2026).
 */
export const veClientes = (p: QuienEs) => p.rol === "administrador";

/**
 * Cajero de oficina (o cobrador sin puesto elegido): además de cobrar, llena los contratos que faltan,
 * pero UNA SOLA VEZ (después solo lo corrige el señor Andrés) y ve los avisos de placa en trámite. Pedido del dueño (dic. 2026).
 */
export const esCajero = (p: QuienEs) => p.rol === "cobrador" && p.puesto !== "ruta";

/**
 * Cobrador de calle (motorizado, puesto "ruta"): NO registra pagos. Solo ve quién no paga y va a buscar a la persona.
 * Pedido del dueño (dic. 2026). La base de datos tampoco le deja registrar pagos.
 */
export const esRuta = (p: QuienEs) => p.rol === "cobrador" && p.puesto === "ruta";

/** Menú según el rol. El cobrador de ruta solo ve "¿Quién no paga?" (es su lista de visitas). */
export const menuPara = (perfil: QuienEs) =>
  MENU.filter(
    (m) =>
      m.roles.includes(perfil.rol) &&
      (!m.soloOficina || veClientes(perfil)) &&
      (!m.soloDueno || esDueno(perfil)) &&
      (!m.soloCajero || esCajero(perfil)) &&
      (!m.noRuta || !esRuta(perfil)),
  );

/** Cajero de oficina → empieza en "Registrar pago"; cobrador de ruta (puerta a puerta) → en "¿Quién no paga?". */
export const inicioPara = (perfil: QuienEs) =>
  perfil.rol === "administrador" ? "/clientes" : perfil.puesto === "ruta" ? "/morosos" : "/pagos/nuevo";

// el cajero de oficina cobra y ve quién no paga; el cobrador de calle solo ve quién no paga
const RUTAS_TRABAJADOR = ["/morosos"];
const RUTAS_COBRO = ["/pagos/nuevo"];
// el cajero de oficina también llena (una sola vez) e imprime los contratos que faltan
const RUTAS_CAJERO = ["/contratos/llenar", "/contratos/documento"];
const RUTAS_DUENO = ["/panel", "/usuarios", "/configuracion"];
// Retiradas del sistema: nadie entra, ni escribiendo el enlace (la pantalla existe, pero sin acceso).
const RUTAS_RETIRADAS = ["/importar"];
export const rutaPermitida = (perfil: QuienEs, ruta: string) =>
  RUTAS_RETIRADAS.some((r) => ruta === r || ruta.startsWith(`${r}/`))
    ? false
    : RUTAS_DUENO.some((r) => ruta === r || ruta.startsWith(`${r}/`))
    ? esDueno(perfil)
    : perfil.rol === "administrador" ||
      RUTAS_TRABAJADOR.some((r) => ruta === r || ruta.startsWith(`${r}/`)) ||
      (esCajero(perfil) && [...RUTAS_COBRO, ...RUTAS_CAJERO].some((r) => ruta === r || ruta.startsWith(`${r}/`)));
