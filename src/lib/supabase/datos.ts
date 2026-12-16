/**
 * Punto único de acceso a datos para las pantallas.
 * - Con NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY → Supabase (real.ts).
 * - Sin ellas, en `npm run dev` o con NEXT_PUBLIC_MODO_PRUEBA=1 → DATOS DE PRUEBA en el
 *   navegador (simulado.ts), con las mismas reglas que la base de datos.
 * - Sin ellas en producción → error de configuración (nunca datos falsos por accidente).
 * Las pantallas solo importan getDatos(); así el modo no las toca.
 */
import type { TramiteVencido } from "@/lib/tramite";
import type {
  Auditoria,
  Bucket,
  FiltroAuditoria,
  Cliente,
  ConsultaPublica,
  Contrato,
  CrearContratoArgs,
  CrearPrestamoArgs,
  Cuenta,
  Cuota,
  Documento,
  Empresa,
  EstadoCliente,
  FilaImportacion,
  Moroso,
  Moto,
  Pago,
  PagoOperacion,
  ClienteOperacion,
  Traspaso,
  Perfil,
  RegistrarPagoArgs,
  RegistrarPagoAnteriorArgs,
  EditarComprobanteArgs,
  CancelarAnticipadoArgs,
  RegistrarPagoResultado,
  ResumenEmpresa,
  CobranzaSemana,
  Puesto,
  Rol,
  EditarContratoArgs,
} from "@/types/database";

export class ErrorDatos extends Error {
  codigo: string;
  constructor(codigo: string, mensaje?: string) {
    super(mensaje ?? codigo);
    this.codigo = codigo;
  }
}

export interface CapitalContrato {
  capital: number | null;
  interesPct: number | null;
  interesMes: number | null;
  gpsMes: number | null;
  fechaEntrega: string | null;
}
export type NuevoCliente = Omit<Cliente, "id" | "creado_en"> & { id?: string };
export type NuevaMoto = Omit<Moto, "id"> & { id?: string };
export interface FiltroPagos {
  contrato_id?: string;
  desde?: string;
  hasta?: string;
  incluir_anulados?: boolean;
}
export interface NuevoUsuario {
  nombre: string;
  email: string;
  clave: string;
  rol: Rol;
  puesto: Puesto;
}

export interface Datos {
  modoPrueba: boolean;
  // sesión
  sesion(): Promise<Perfil | null>;
  ingresar(email: string, clave: string): Promise<Perfil>;
  salir(): Promise<void>;
  /** Avisa si la sesión se cierra sola (venció o se cerró desde otro lado). Devuelve cómo dejar de escuchar. */
  alPerderSesion(fn: () => void): () => void;
  // catálogos
  empresas(): Promise<Empresa[]>;
  cuentas(): Promise<Cuenta[]>; // solo activas
  todasLasCuentas(): Promise<Cuenta[]>; // incluye desactivadas (Configuración)
  /** Sin id crea la empresa; con id la edita. */
  guardarEmpresa(e: Omit<Empresa, "id"> & { id?: string }): Promise<void>;
  /** Solo si no tiene clientes, motos, cuentas ni contratos. */
  eliminarEmpresa(id: string): Promise<void>;
  /** Solo si no tiene pagos; si los tiene, se desactiva. */
  eliminarCuenta(id: string): Promise<void>;
  guardarCuenta(c: Omit<Cuenta, "id"> & { id?: string }): Promise<void>;
  // vistas
  estadoClientes(): Promise<EstadoCliente[]>;
  morosos(): Promise<Moroso[]>;
  resumenEmpresas(): Promise<ResumenEmpresa[]>;
  /** Cobrado vs esperado de las últimas semanas, por empresa (solo el dueño). */
  cobranzaSemanal(semanas?: number): Promise<CobranzaSemana[]>;
  /** Primer día del mes anterior ("2026-10-01") si tuvo pagos y su reporte aún no se descarga; si no, null. */
  reportePendiente(): Promise<string | null>;
  marcarReporteDescargado(mes: string): Promise<void>;
  guardarDocumentoContrato(id: string, documento: Record<string, string>): Promise<void>;
  /** Espacio que ocupan las fotos en Supabase Storage (solo el dueño). */
  usoFotos(): Promise<{ bytes: number; archivos: number; limite: number }>;
  // clientes
  clientes(): Promise<Cliente[]>;
  cliente(id: string): Promise<Cliente | null>;
  guardarCliente(c: NuevoCliente): Promise<Cliente>;
  documentos(clienteId: string): Promise<Documento[]>;
  /** Qué fotos tiene cada cliente (sin las rutas): para la pantalla "Datos pendientes". */
  resumenDocumentos(): Promise<Pick<Documento, "cliente_id" | "tipo" | "contrato_id" | "moto_id">[]>;
  agregarDocumento(d: Omit<Documento, "id" | "creado_en">): Promise<Documento>;
  borrarDocumento(id: string): Promise<void>;
  // motos y contratos
  motos(): Promise<Moto[]>;
  /** Marca (o desmarca) que el cliente le pertenece al señor Elvis. Solo administradores. */
  marcarDeElvis(clienteId: string, deElvis: boolean): Promise<void>;
  /** Cliente de Elvis: marca (o desmarca) que este vehículo/préstamo es del señor Andrés. Solo administradores. */
  marcarDeAndres(contratoId: string, deAndres: boolean): Promise<void>;
  /**
   * Crea o edita un vehículo. Si al crear la placa ya existe y ese vehículo está libre (al cliente anterior se le
   * cerró el contrato), se le pasa a este cliente como vehículo nuevo; el historial del anterior no cambia.
   */
  guardarMoto(m: NuevaMoto): Promise<Moto>;
  /** Solo si no tiene contratos. */
  eliminarMoto(id: string): Promise<void>;
  /** Elimina el cliente con sus contratos, cuotas, pagos y fotos (solo el dueño). */
  eliminarCliente(id: string): Promise<void>;
  /** Elimina el contrato con sus cuotas, pagos y fotos de pago (solo el dueño). */
  eliminarContrato(id: string): Promise<void>;
  /** Cambia cuota, n.º de cuotas o fecha: rehace el cronograma y reaplica los pagos (solo el dueño). */
  editarContrato(id: string, c: EditarContratoArgs): Promise<void>;
  /** Convierte un contrato de vehículo a préstamo (si se registró por error como vehículo): archiva la moto y conserva cuotas y pagos. */
  convertirAPrestamo(id: string): Promise<void>;
  /**
   * Traspaso (solo el dueño): el vehículo pasa a otra persona con su deuda y su cronograma (mismo contrato, cuotas y pagos).
   * El contrato queda por llenar y firmar de nuevo; el firmado del anterior se queda en sus documentos.
   */
  traspasarContrato(contratoId: string, clienteNuevoId: string, motivo: string): Promise<void>;
  /** Traspasos en los que estuvo este cliente (dio o recibió un vehículo). Solo administradores. */
  traspasos(clienteId: string): Promise<Traspaso[]>;
  /** Capital, interés (% anual desde S/ 12 000 o soles por mes por debajo de S/ 12 000), GPS por mes y fecha de entrega. Solo administradores. */
  guardarCapital(id: string, c: CapitalContrato): Promise<void>;
  contratos(): Promise<Contrato[]>;
  /** Archivar (ya no está en la empresa) o restaurar un cliente o un vehículo. Solo sin contrato activo. */
  archivar(tipo: "cliente" | "moto", id: string, archivar: boolean, motivo?: string): Promise<void>;
  /** Últimos movimientos registrados (quién hizo qué), del más nuevo al más viejo. Solo administradores. */
  auditoria(filtro: FiltroAuditoria): Promise<Auditoria[]>;
  /** Contratos activos sin llenar o sin el firmado subido (aviso del menú, solo el dueño). */
  contratosPorFirmar(): Promise<number>;
  /** Contratos activos con 4 semanas de deuda o más: vehículos para inmovilizar (aviso del menú, solo administradores). */
  porInmovilizar(): Promise<number>;
  /** Placas en trámite con 30 días o más y sin contrato firmado subido (aviso para hacer el contrato). */
  tramitesVencidos(): Promise<TramiteVencido[]>;
  contrato(id: string): Promise<Contrato | null>;
  crearContrato(args: CrearContratoArgs): Promise<string>;
  /** Crea un préstamo de dinero (contrato sin vehículo). Devuelve el id del contrato. */
  crearPrestamo(args: CrearPrestamoArgs): Promise<string>;
  cuotas(contratoId: string): Promise<Cuota[]>;
  cerrarContrato(contratoId: string, motivo: string): Promise<void>;
  importarCliente(fila: FilaImportacion): Promise<string>;
  // pagos
  pagos(filtro?: FiltroPagos): Promise<Pago[]>;
  registrarPago(args: RegistrarPagoArgs): Promise<RegistrarPagoResultado>;
  /** Sube el comprobante de cuotas que el cuaderno ya daba por pagadas (solo el dueño). Devuelve el id del pago. */
  registrarPagoAnterior(args: RegistrarPagoAnteriorArgs): Promise<string>;
  /** Cancelación anticipada: registra el pago y descuenta el resto; el contrato queda terminado. Solo administradores. */
  cancelarAnticipado(args: CancelarAnticipadoArgs): Promise<string>;
  anularPago(pagoId: string, motivo: string): Promise<void>;
  /** Corrige la fecha de un pago que se registró en otra fecha por error; recalcula el estado de las cuotas (solo el dueño). */
  editarFechaPago(pagoId: string, fecha: string): Promise<void>;
  /** Corrige el monto y la fecha de un pago registrado con error; recalcula el estado de las cuotas (solo el dueño). */
  editarPago(pagoId: string, monto: number, fecha: string): Promise<void>;
  /** Corrige el comprobante de un pago (captura, medio, cuenta, n.º de operación, entidad). Solo el dueño. */
  editarComprobantePago(args: EditarComprobanteArgs): Promise<void>;
  /** Marca que ya se le envió un recordatorio de WhatsApp a este cliente (para saber a quién ya se contactó). */
  marcarRecordatorio(contratoId: string): Promise<void>;
  /** Busca pagos por su n.º de operación y devuelve de qué cliente vino cada uno (solo el dueño). */
  buscarPorOperacion(nro: string): Promise<PagoOperacion[]>;
  /** Buscador general: clientes con un n.º de operación registrado a su nombre (igual, o que lo contenga desde 6 caracteres). */
  buscarClientePorOperacion(nro: string): Promise<ClienteOperacion[]>;
  // público
  consultaPublica(dni: string): Promise<ConsultaPublica | null>;
  // usuarios
  usuarios(): Promise<Perfil[]>;
  crearUsuario(u: NuevoUsuario): Promise<void>;
  actualizarUsuario(id: string, cambios: Partial<Pick<Perfil, "rol" | "activo">>): Promise<void>;
  /** Nombre y/o contraseña de un trabajador (solo el dueño). */
  editarUsuario(id: string, cambios: { nombre?: string; clave?: string; puesto?: Puesto }): Promise<void>;
  /** Contraseña de la persona que tiene la sesión abierta. */
  cambiarMiClave(clave: string): Promise<void>;
  /** ¿Soy EL dueño? Solo él nombra o quita administradores. */
  soyDueno(): Promise<boolean>;
  // archivos
  subirArchivo(bucket: Bucket, ruta: string, archivo: Blob): Promise<void>;
  borrarArchivo(bucket: Bucket, ruta: string): Promise<void>;
  urlArchivo(bucket: Bucket, ruta: string): Promise<string | null>;
}

let instancia: Datos | null = null;

export function hayConexionReal(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

/** Modo de prueba permitido: en desarrollo, o si se pide explícitamente (demo). */
function modoPruebaPermitido(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_MODO_PRUEBA === "1";
}

export async function getDatos(): Promise<Datos> {
  if (instancia) return instancia;
  if (hayConexionReal() && process.env.NEXT_PUBLIC_MODO_PRUEBA !== "1") {
    const { crearDatosReales } = await import("./real");
    instancia = crearDatosReales();
  } else if (modoPruebaPermitido()) {
    const { crearDatosSimulados } = await import("./simulado");
    instancia = crearDatosSimulados();
  } else {
    throw new ErrorDatos(
      "CONFIGURACION",
      "Falta configurar la conexión a la base de datos (NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY).",
    );
  }
  return instancia;
}
