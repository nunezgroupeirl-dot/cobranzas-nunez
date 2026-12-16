/**
 * Tipos de la base de datos (supabase/esquema.sql).
 * Tablas, vistas y funciones usan exactamente estos nombres de columnas.
 * Si cambias el esquema, actualiza este archivo en el mismo commit.
 */

export type Rol = "administrador" | "cobrador";
/** Los cobradores trabajan en la oficina (caja) o en la calle (ruta). Mismos permisos, distinta pantalla de inicio. */
export type Puesto = "oficina" | "ruta";
export type Frecuencia = "diario" | "semanal" | "quincenal" | "mensual";
export type Color = "verde" | "amarillo" | "rojo";
export type MedioPago = "yape" | "plin" | "banco" | "agente" | "efectivo";
export type TipoDocumento =
  | "cliente"
  | "cliente_contrato"
  | "dni"
  | "dni_reverso"
  | "moto" // frente del vehículo
  | "moto_atras"
  | "moto_izquierda"
  | "moto_derecha"
  | "tarjeta_frente" // tarjeta de propiedad del vehículo
  | "tarjeta_reverso"
  | "fachada"
  | "recibo"
  | "otro"
  | "contrato";
/** DNI o Carné de Extranjería */
export type TipoDoc = "DNI" | "CE" | "CEDULA" | "PASAPORTE";
export type Bucket = "evidencias" | "documentos";

/* ---------- Tablas ---------- */

export interface Empresa {
  id: string;
  nombre: string;
  ruc: string | null;
  // salen en el contrato impreso
  representante?: string | null;
  representante_dni?: string | null;
  domicilio?: string | null;
}

export interface Cuenta {
  id: string;
  /** null = Yape o Plin personal (sirve para todas las empresas) */
  empresa_id: string | null;
  nombre: string; // se arma solo: "BCP 1947379402012 · Andrés Núñez"
  entidad?: string | null; // BCP, Interbank, Yape, Plin…
  titular?: string | null; // a nombre de quién está
  numero?: string | null; // número de cuenta o de celular
  medio: MedioPago;
  activa: boolean;
}

export interface Perfil {
  id: string;
  nombre: string;
  email: string;
  rol: Rol;
  puesto?: Puesto | null; // solo cobradores
  activo: boolean;
  /** el dueño (Andrés): el único que ve el Panel del dueño y los ingresos */
  es_dueno?: boolean;
}

export interface Cliente {
  id: string;
  empresa_id: string;
  nombres: string;
  dni: string | null; // número del documento (DNI, Carné, Cédula o Pasaporte; este último puede llevar letras); null = falta
  /** qué documento es; se elige antes de escribir el número */
  tipo_doc?: TipoDoc | null;
  celular: string | null;
  celular2?: string | null; // otro número (algunos clientes tienen dos)
  direccion: string | null;
  referencia: string | null;
  /** quién lo recomendó o el asesor de tienda que lo mandó a la empresa */
  recomendado_por?: string | null;
  ubicacion?: string | null; // enlace de Google Maps o "lat,lng"
  creado_en: string;
  /** ya no está en la empresa: no sale en las listas, sí en Archivados e Histórico */
  archivado?: boolean;
  archivado_en?: string | null;
  archivado_motivo?: string | null;
  /** el cliente le pertenece al señor Elvis (primo del dueño): sale "(Elvis)" junto a su nombre */
  de_elvis?: boolean;
}

export interface Documento {
  id: string;
  cliente_id: string;
  tipo: TipoDocumento;
  ruta: string; // empresa_id/cliente_id/archivo.jpg en el bucket "documentos"
  contrato_id?: string | null; // solo las páginas del contrato firmado
  moto_id?: string | null; // fotos del vehículo: a cuál de sus vehículos pertenecen
  creado_en: string;
}

export interface Moto {
  id: string;
  cliente_id: string | null;
  empresa_id: string;
  placa: string | null; // null = falta (importado del cuaderno) o está en trámite
  /** La placa aún no sale: no cuenta como dato pendiente. */
  placa_tramite?: boolean;
  /** desde cuándo estuvo con placa en trámite (no se borra al registrar la placa) */
  tramite_desde?: string | null;
  tipo: string; // "Lineal", "Scooter", "Trimoto", "Otro"
  marca: string;
  color: string;
  // ficha técnica (sale en el contrato impreso)
  modelo?: string | null;
  anio?: number | null;
  clase?: string | null;
  combustible?: string | null;
  serie?: string | null;
  motor?: string | null;
  carroceria?: string | null;
  /** vehículo adicional de un contrato con varios vehículos (el principal es contratos.moto_id) */
  contrato_id?: string | null;
  creado_en?: string;
  archivado?: boolean;
  archivado_en?: string | null;
  archivado_motivo?: string | null;
}

export interface Contrato {
  id: string;
  cliente_id: string;
  /** en un préstamo de dinero no hay vehículo (llega null de la base); se usa junto con `tipo` */
  moto_id: string;
  /** "vehiculo" = venta con vehículo; "prestamo" = préstamo de dinero (sin vehículo). Por defecto vehículo. */
  tipo?: "vehiculo" | "prestamo";
  empresa_id: string;
  monto_cuota: number;
  nro_cuotas: number;
  fecha_inicio: string; // fecha de la primera cuota (YYYY-MM-DD)
  frecuencia?: Frecuencia; // cada cuánto se paga (por defecto semanal)
  precio_total: number | null; // precio de la moto
  inicial: number | null; // cuota inicial entregada
  capital?: number | null; // capital prestado (solo administradores)
  interes_pct?: number | null; // capital desde S/ 12 000: % de interés al año, proporcional al plazo (solo administradores)
  interes_mes?: number | null; // capital por debajo de S/ 12 000: interés en soles por mes (solo administradores)
  gps_mes?: number | null; // GPS en soles por mes, sumado al precio total (solo administradores)
  fecha_entrega?: string | null; // fecha en que se entrega el vehículo
  descuento?: number; // cancelación anticipada: interés no usado que se descontó
  descuento_pago_id?: string | null; // el pago con que se canceló
  cuotas_pagadas_inicial: number; // cuotas que ya estaban pagadas al pasar del cuaderno
  observaciones: string | null;
  estado: "activo" | "terminado" | "anulado"; // anulado = cerrado por el administrador
  cerrado_motivo: string | null;
  creado_en: string;
  documento?: Record<string, string> | null; // datos del contrato impreso llenados en la página
  recordatorio_en?: string | null; // cuándo se le envió el último recordatorio de WhatsApp
  /** cliente del señor Elvis, pero este vehículo (o préstamo) es del señor Andrés: sale "(Andrés)" */
  de_andres?: boolean;
}

export type EstadoCuota = "pagada_a_tiempo" | "pagada_con_atraso" | "vencida" | "pendiente";

export interface Cuota {
  id: string;
  contrato_id: string;
  numero: number;
  fecha_vencimiento: string;
  monto: number;
  monto_pagado: number;
  fecha_pago: string | null; // fecha REAL en que quedó pagada
  estado: EstadoCuota;
}

export interface Pago {
  id: string;
  contrato_id: string;
  monto: number;
  fecha_pago: string;
  medio: MedioPago;
  cuenta_id: string | null;
  nro_operacion: string | null;
  foto_ruta: string;
  foto_hash: string;
  registrado_por: string; // perfil id
  registrado_por_nombre: string;
  creado_en: string;
  anulado: boolean;
  motivo_anulacion: string | null;
  /** Comprobante de cuotas que el cuaderno ya daba por pagadas: el pago va justo a esas cuotas. */
  cuotas_anteriores?: number[] | null;
  /** pagó desde una entidad que no está entre las cuentas (Lemon, Scotiabank…) */
  entidad_origen?: string | null;
  /** pago en efectivo: quién cobró en caja o quién lo subió al sistema */
  nota?: string | null;
}

/** Resultado de buscar un pago por su n.º de operación (solo el dueño): el pago y de qué cliente vino. */
export interface PagoOperacion {
  pago_id: string;
  fecha_pago: string;
  monto: number;
  medio: MedioPago;
  nro_operacion: string | null;
  entidad_origen: string | null;
  cuenta: string | null;
  foto_ruta: string;
  anulado: boolean;
  /** nombre de quien registró el pago */
  registrado_por: string;
  cliente: string;
  dni: string | null;
  empresa: string;
  /** "vehiculo" o "prestamo" */
  tipo: string;
  placa: string | null;
}

/** Traspaso: el vehículo (con su deuda y cronograma) pasó de un cliente a otro. Solo el dueño lo hace. */
export interface Traspaso {
  id: string;
  contrato_id: string;
  cliente_anterior: string | null;
  cliente_nuevo: string | null;
  nombre_anterior: string;
  nombre_nuevo: string;
  /** lo que faltaba pagar al momento del traspaso */
  deuda: number;
  motivo: string;
  creado_en: string;
}

/** Buscador general: un cliente encontrado por un n.º de operación registrado a su nombre (pagos y cronograma). */
export interface ClienteOperacion {
  contrato_id: string;
  cliente_id: string;
  cliente: string;
  empresa: string;
  /** "vehiculo" o "prestamo" */
  tipo: string;
  placa: string | null;
  contrato_activo: boolean;
  nro_operacion: string;
  fecha_pago: string;
  monto: number;
  anulado: boolean;
}

/* ---------- Vistas ---------- */

/** v_estado_cliente: una fila por contrato activo */
export interface EstadoCliente {
  contrato_id: string;
  cliente_id: string;
  /** "vehiculo" o "prestamo" (préstamo de dinero, sin placa) */
  tipo?: "vehiculo" | "prestamo";
  cliente: string;
  dni: string | null;
  placa: string | null;
  celular: string | null;
  celular2?: string | null; // otro número (algunos clientes tienen dos)
  /** contrato con varios vehículos: las placas de los demás, "1234-AB · EN TRÁMITE" */
  otras_placas?: string | null;
  empresa_id: string;
  empresa: string;
  cuota: number;
  semanas_atraso: number;
  deuda: number;
  color: Color;
  ultimo_pago: string | null;
  proxima_cuota: string | null;
  direccion?: string | null;
  ubicacion?: string | null;
  tipo_doc?: TipoDoc | null;
  /** vencimiento de la cuota impaga más antigua */
  vencida_desde?: string | null;
  /** 4 semanas de deuda o más: hay que inmovilizar el vehículo */
  inmovilizar?: boolean;
  /** cada cuánto paga: diario, semanal, quincenal o mensual (para el recordatorio de WhatsApp) */
  frecuencia?: Frecuencia;
  /** cuándo se le envió el último recordatorio de WhatsApp (para saber a quién ya se contactó) */
  recordatorio_en?: string | null;
  /** el cliente le pertenece al señor Elvis: sale "(Elvis)" junto a su nombre */
  de_elvis?: boolean;
  /** color del vehículo (no confundir con `color`, que es el semáforo); null en un préstamo o si no se anotó */
  color_vehiculo?: string | null;
  /** como otras_placas, con el color de cada uno: "1234-AB (rojo) · EN TRÁMITE (azul)" */
  otras_placas_color?: string | null;
  /** cliente del señor Elvis, pero este vehículo es del señor Andrés (solo cuenta si de_elvis) */
  de_andres?: boolean;
}

/** v_morosos: igual a v_estado_cliente, solo con atraso, de más a menos semanas */
export type Moroso = EstadoCliente;

/** v_resumen_empresa: solo el dueño recibe filas (es_dueno()); otro administrador recibe la lista vacía */
export interface ResumenEmpresa {
  empresa_id: string;
  empresa: string;
  cobrado_hoy: number;
  cobrado_semana: number;
  esperado_semana: number;
  clientes_verde: number;
  clientes_amarillo: number;
  clientes_rojo: number;
  deuda: number;
  /** clientes registrados (no archivados) con contrato en esta empresa o puestos en ella */
  clientes_registrados?: number;
  /** vehículos registrados (no archivados) de esta empresa */
  vehiculos?: number;
  /** lo que falta cobrar de los contratos activos (vencido + por vencer) */
  por_cobrar?: number;
  /** clientes registrados en total (un cliente con vehículos en dos empresas cuenta una vez) */
  clientes_total?: number;
  /** pagos de cuotas de este mes (calendario) */
  cobrado_mes?: number;
  /** todos los pagos de cuotas registrados */
  cobrado_total?: number;
  /** iniciales de los contratos */
  iniciales?: number;
}

/** Una semana (lunes) de una empresa: lo cobrado frente a las cuotas que vencían. */
export interface CobranzaSemana {
  semana: string;
  empresa_id: string;
  cobrado: number;
  esperado: number;
  /** contratos que tenían una cuota esa semana */
  contratos: number;
  /** de esos, cuántos pagaban su primera cuota */
  nuevos: number;
}

/* ---------- Funciones ---------- */

export interface CrearContratoArgs {
  cliente_id: string;
  moto_id: string;
  monto_cuota: number;
  nro_cuotas: number;
  fecha_inicio: string;
  precio_total?: number | null;
  inicial?: number | null;
  frecuencia?: Frecuencia;
  /** cuotas que ya pagó antes de registrarlo (quedan como "del cuaderno": se les puede subir el boucher) */
  cuotas_pagadas?: number;
}

/** Crear un préstamo de dinero (sin vehículo). Lo cobra por días y cuotas, igual que una venta. */
export interface CrearPrestamoArgs {
  cliente_id: string;
  empresa_id: string;
  monto_cuota: number;
  nro_cuotas: number;
  fecha_inicio: string;
  frecuencia?: Frecuencia;
  precio_total?: number | null;
  inicial?: number | null;
  /** capital e interés (solo administradores); el cliente no los ve */
  capital?: number | null;
  interes_pct?: number | null;
  interes_mes?: number | null;
  gps_mes?: number | null;
  observaciones?: string | null;
  /** cuotas que ya venía pagando antes del sistema (cada una se sube después con su comprobante) */
  cuotas_pagadas?: number;
}

/** Datos editables de un contrato (solo el dueño). Al guardar se rehace el cronograma. */
export interface EditarContratoArgs {
  monto_cuota: number;
  nro_cuotas: number;
  fecha_inicio: string;
  precio_total: number | null;
  inicial: number | null;
  cuotas_pagadas: number;
  observaciones: string | null;
  /** si no se manda, se queda la de antes */
  frecuencia?: Frecuencia;
}

/** Una fila de la plantilla Excel de clientes (importar_cliente) */
export interface FilaImportacion {
  fila: number; // número de fila en el Excel (para los mensajes)
  empresa: string;
  nombres: string;
  dni: string;
  celular: string;
  direccion: string;
  referencia: string;
  tipo: string;
  placa: string;
  marca: string;
  color: string;
  cuota: number | null;
  nro_cuotas: number | null;
  fecha_inicio: string | null; // YYYY-MM-DD
  frecuencia: string;
  cuotas_pagadas: number | null;
  ultimo_pago: string | null; // YYYY-MM-DD
  observaciones: string;
  precio?: number | null; // precio de la moto (opcional)
  inicial?: number | null; // inicial entregada (opcional)
}

export interface RegistrarPagoArgs {
  contrato_id: string;
  monto: number;
  fecha_pago: string;
  medio: MedioPago;
  cuenta_id: string | null;
  nro_operacion: string | null;
  foto_ruta: string;
  foto_hash: string;
  /** "Otra entidad": de qué banco o billetera hizo la transferencia */
  entidad_origen?: string | null;
  /** solo efectivo: nota de quién cobró en caja o quién lo sube al sistema */
  nota?: string | null;
}

/**
 * Corregir el comprobante de un pago (solo el dueño): la captura, el medio, la cuenta, el n.º de operación y la
 * entidad de origen. Sin foto nueva (ruta y hash nulos) se queda la que tenía. El monto y la fecha van aparte.
 */
export interface EditarComprobanteArgs {
  pago_id: string;
  medio: MedioPago;
  cuenta_id: string | null;
  nro_operacion: string | null;
  /** "Otra entidad" (se guarda como banco): de qué banco o billetera hizo la transferencia */
  entidad_origen: string | null;
  foto_ruta: string | null;
  foto_hash: string | null;
}

/** Comprobante de cuotas pagadas antes del sistema (del cuaderno). El monto es la suma de esas cuotas. */
export type RegistrarPagoAnteriorArgs = Omit<RegistrarPagoArgs, "monto"> & { cuotas: number[] };

export interface RegistrarPagoResultado {
  pago_id: string;
  cuotas_cubiertas: number[];
}

export type ErrorPago = "OPERACION_REPETIDA" | "IMAGEN_REPETIDA" | "MONTO_INVALIDO" | "SIN_FOTO";

/** Un contrato activo tal como lo ve el cliente en la consulta pública. */
export interface ContratoPublico {
  /** "PRÉSTAMO" en un préstamo de dinero (la base lo pone así: no tiene placa) */
  placa: string | null;
  /** tipo registrado del vehículo ("Mototaxi", "Auto", "Lineal"…); null en un préstamo */
  tipo_vehiculo?: string | null;
  cuota: number;
  frecuencia: Frecuencia;
  /** cuántas cuotas tiene el contrato (para "S/ 379.40 × 52 semanas · 12 meses") */
  nro_cuotas?: number;
  /** la placa todavía está en trámite */
  tramite?: boolean;
  total: number; // todo el contrato
  pagado: number;
  saldo: number; // lo que le falta pagar en total
  deuda: number; // lo vencido hoy
  semanas_atraso: number;
  proxima_fecha: string | null;
  proxima_monto: number | null;
  /** últimos pagos, del más nuevo al más antiguo, con el saldo que quedó después de cada uno */
  pagos: { fecha: string; monto: number; saldo: number }[];
}

/** Consulta por DNI: nombre reservado ("Rosa Q. H.") y todos sus contratos activos. */
export interface ConsultaPublica {
  nombre: string;
  contratos: ContratoPublico[];
}

/** Un movimiento de la auditoría (lo escribe la base de datos sola en cada cambio). */
export interface Auditoria {
  id: number;
  usuario_id: string | null;
  accion: "insert" | "update" | "delete";
  tabla: string;
  registro_id: string | null;
  detalle: Record<string, unknown> | null;
  creado_en: string;
}

export interface FiltroAuditoria {
  tabla?: string;
  usuario_id?: string;
  desde?: string;
  hasta?: string;
  limite?: number;
  offset?: number;
}

/** Cancelación anticipada: el pago con que el cliente cancela todo (el resto se descuenta). */
export interface CancelarAnticipadoArgs {
  contrato_id: string;
  monto: number;
  fecha_pago: string;
  medio: MedioPago;
  cuenta_id: string | null;
  nro_operacion: string | null;
  foto_ruta: string;
  foto_hash: string;
}
