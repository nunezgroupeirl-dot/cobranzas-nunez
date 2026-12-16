/**
 * Acceso a Supabase. Usa las tablas, vistas y funciones de supabase/esquema.sql.
 *
 * - La seguridad real está en la base de datos (RLS + funciones): el frontend solo
 *   usa la llave pública (anon) y la sesión del usuario.
 * - Supabase devuelve como máximo 1000 filas por consulta: `todas()` pagina para
 *   que las listas grandes (clientes, pagos de un mes) lleguen completas.
 */
import { normalizarPlaca } from "@/lib/placa";
import { alfabetico } from "@/lib/texto";
import { tramitesVencidos } from "@/lib/tramite";
import type { PostgrestError } from "@supabase/supabase-js";
import type {
  Auditoria,
  Cliente,
  ConsultaPublica,
  Contrato,
  Cuenta,
  Cuota,
  Documento,
  Empresa,
  EstadoCliente,
  Moto,
  Pago,
  PagoOperacion,
  ClienteOperacion,
  Traspaso,
  Perfil,
  RegistrarPagoResultado,
  ResumenEmpresa,
  CobranzaSemana,
  Bucket,
} from "@/types/database";
import { supabaseNavegador } from "./cliente";
import { crearAlmacen } from "./almacen";
import { ErrorDatos, type Datos } from "./datos";
import { fechaOperativaLima } from "./reglas";
import { mesAnterior, siguienteMes } from "@/lib/letras";

/** Códigos que lanza la base de datos y que la pantalla traduce (ver MENSAJE_ERROR) */
const CODIGOS = ["OPERACION_REPETIDA", "IMAGEN_REPETIDA", "MONTO_INVALIDO", "SIN_FOTO", "SIN_PERMISO", "DEMASIADAS_CONSULTAS"];
const TAMANO_PAGINA = 1000;
const COLUMNAS_MOTO = "id, cliente_id, empresa_id, placa, placa_tramite, archivado, archivado_en, archivado_motivo, tipo, marca, color, modelo, anio, clase, combustible, serie, motor, carroceria, contrato_id, creado_en";

type ErrorSupabase = Pick<PostgrestError, "message" | "code"> | { message: string; code?: string };

function lanzar(error: ErrorSupabase | null | undefined): void {
  if (!error) return;
  const mensaje = error.message ?? "";
  const codigo = CODIGOS.find((c) => mensaje.includes(c));
  if (codigo) throw new ErrorDatos(codigo, mensaje);
  if (error.code === "23505") throw new ErrorDatos("REPETIDO", traducirUnico(mensaje));
  if (error.code === "42501" || /permission denied|row-level security/i.test(mensaje))
    throw new ErrorDatos("SIN_PERMISO", "No tienes permiso para hacer esto.");
  if (/JWT|session/i.test(mensaje)) throw new ErrorDatos("SIN_SESION", "Tu sesión terminó. Vuelve a ingresar.");
  if (/Failed to fetch|NetworkError|network/i.test(mensaje))
    throw new ErrorDatos("SIN_CONEXION", "No hay conexión a internet. Revisa la señal e inténtalo otra vez.");
  // Los mensajes que escribe la base de datos ya están en español
  throw new ErrorDatos(error.code ?? "ERROR", mensaje || "Algo salió mal. Inténtalo otra vez.");
}

function traducirUnico(mensaje: string): string {
  if (mensaje.includes("clientes_dni")) return "Ya existe un cliente con ese DNI.";
  if (mensaje.includes("motos_placa")) return "Ya existe un vehículo con esa placa.";
  if (mensaje.includes("empresas_nombre")) return "Ya existe una empresa con ese nombre.";
  return "Ese dato ya está registrado.";
}

function fila<T>(r: { data: unknown; error: ErrorSupabase | null }): T | null {
  lanzar(r.error);
  return (r.data ?? null) as T | null;
}

/** Trae todas las filas de una consulta, de 1000 en 1000. */
async function todas<T>(
  consulta: (desde: number, hasta: number) => PromiseLike<{ data: unknown; error: ErrorSupabase | null }>,
): Promise<T[]> {
  const resultado: T[] = [];
  for (let desde = 0; ; desde += TAMANO_PAGINA) {
    const r = await consulta(desde, desde + TAMANO_PAGINA - 1);
    lanzar(r.error);
    const lote = (r.data ?? []) as T[];
    resultado.push(...lote);
    if (lote.length < TAMANO_PAGINA) return resultado;
  }
}

/** Postgres devuelve numeric como texto en algunos casos: lo pasamos a número. */
const num = (v: unknown): number => (typeof v === "number" ? v : Number(v ?? 0));
const numONull = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

const normalizarEstado = (e: EstadoCliente): EstadoCliente => ({ ...e, cuota: num(e.cuota), deuda: num(e.deuda), semanas_atraso: num(e.semanas_atraso) });
const normalizarContrato = (c: Contrato): Contrato => ({ ...c, monto_cuota: num(c.monto_cuota), precio_total: numONull(c.precio_total), inicial: numONull(c.inicial) });
const normalizarCuota = (c: Cuota): Cuota => ({ ...c, monto: num(c.monto), monto_pagado: num(c.monto_pagado) });

type PagoConPerfil = Omit<Pago, "registrado_por_nombre"> & { perfil: { nombre: string } | null };

export function crearDatosReales(): Datos {
  const sb = supabaseNavegador();

  /**
   * Antes de registrarle a un cliente un vehículo cuya placa ya existe: solo se puede si está libre.
   * Con contrato activo (de otro cliente o del mismo) o a nombre de otro cliente, se explica qué hacer primero.
   * Si cambia de empresa y tuvo contratos de otro cliente, se pide dejarlo en la misma empresa: la base le cambiaría
   * la empresa también al contrato cerrado del cliente anterior (y con él, sus pagos en los reportes).
   */
  async function exigirVehiculoLibre(v: Moto, clienteId: string | null, empresaId: string | null) {
    const placa = v.placa ?? "";
    const filtro = v.contrato_id ? `moto_id.eq.${v.id},id.eq.${v.contrato_id}` : `moto_id.eq.${v.id}`;
    const suyos = await todas<{ id: string; cliente_id: string; estado: string }>((a, b) => sb.from("contratos").select("id, cliente_id, estado").or(filtro).order("id").range(a, b));
    const nombre = async (cid: string) => fila<{ nombres: string }>(await sb.from("clientes").select("nombres").eq("id", cid).maybeSingle())?.nombres ?? "otro cliente";
    const activo = suyos.find((c) => c.estado === "activo");
    if (activo && activo.cliente_id === clienteId) throw new ErrorDatos("REPETIDO", "Ya existe un vehículo con esa placa.");
    if (activo)
      throw new ErrorDatos(
        "VEHICULO_OCUPADO",
        `El vehículo ${placa} tiene un contrato activo con ${await nombre(activo.cliente_id)}. Para dárselo a otra persona, primero ciérrale ese contrato (Ver contrato → Cerrar contrato).`,
      );
    if (v.cliente_id && v.cliente_id !== clienteId && !v.archivado)
      throw new ErrorDatos(
        "VEHICULO_OCUPADO",
        `El vehículo ${placa} está registrado a nombre de ${await nombre(v.cliente_id)}. Si ya no es suyo, quítaselo primero (ciérrale el contrato o archiva el vehículo) y vuelve a intentar.`,
      );
    if (empresaId && empresaId !== v.empresa_id && suyos.some((c) => c.cliente_id !== clienteId)) {
      const empresa = fila<{ nombre: string }>(await sb.from("empresas").select("nombre").eq("id", v.empresa_id).maybeSingle())?.nombre ?? "su empresa";
      throw new ErrorDatos(
        "OTRA_EMPRESA",
        `El vehículo ${placa} es de ${empresa}: regístralo en esa misma empresa (pasarlo a otra cambiaría también la empresa del contrato cerrado del cliente anterior).`,
      );
    }
  }
  const almacen = crearAlmacen(sb); // fotos: Worker con R2 o Supabase Storage
  /** Llama a la Edge Function "usuarios"; su mensaje de error en español viene en el cuerpo de la respuesta. */
  const funcionUsuarios = async (cuerpo: Record<string, unknown>, porDefecto: string) => {
    const { data, error } = await sb.functions.invoke("usuarios", { body: cuerpo });
    if (error) {
      let mensaje = porDefecto;
      const contexto = (error as { context?: Response }).context;
      if (contexto && typeof contexto.json === "function") {
        const respuesta = await contexto.json().catch(() => null);
        if (respuesta?.error) mensaje = String(respuesta.error);
      } else if (/Failed to send|fetch/i.test(error.message)) {
        mensaje = "No se pudo conectar con la función de usuarios. ¿Está desplegada en Supabase?";
      }
      throw new ErrorDatos("USUARIO", mensaje);
    }
    if (data?.error) throw new ErrorDatos("USUARIO", String(data.error));
  };

  /** Borra una fila; si otra tabla la usa (llave foránea), explica qué hacer. */
  const borrarFila = async (tabla: string, id: string, enUso: string) => {
    const r = await sb.from(tabla).delete().eq("id", id).select("id");
    if (r.error?.code === "23503") throw new ErrorDatos("EN_USO", enUso);
    lanzar(r.error);
    if (!r.data?.length) throw new ErrorDatos("SIN_PERMISO", "No tienes permiso para eliminar esto.");
  };
  /** Después de borrar los registros, se borran sus fotos (si alguna falla, no detiene nada). */
  const borrarFotos = (bucket: Bucket, rutas: string[]) => Promise.all(rutas.map((ruta) => almacen.borrar(bucket, ruta).catch(() => undefined)));

  const perfilDe = async (userId: string): Promise<Perfil | null> =>
    fila<Perfil>(await sb.from("perfiles").select("*").eq("id", userId).maybeSingle());

  return {
    modoPrueba: false,

    /* ---------------- sesión ---------------- */
    async sesion() {
      const { data } = await sb.auth.getSession();
      const usuario = data.session?.user;
      if (!usuario) return null;
      const p = await perfilDe(usuario.id).catch(() => null);
      return p && p.activo ? p : null;
    },
    async ingresar(email, clave) {
      const { data, error } = await sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: clave });
      if (error || !data.user) {
        if (error && /fetch|network/i.test(error.message)) throw new ErrorDatos("SIN_CONEXION", "No hay conexión a internet.");
        throw new ErrorDatos("CREDENCIALES", "Correo o contraseña incorrectos.");
      }
      const p = await perfilDe(data.user.id);
      if (!p || !p.activo) {
        await sb.auth.signOut({ scope: "local" });
        throw new ErrorDatos("INACTIVO", "Este usuario está desactivado. Pide acceso al administrador.");
      }
      return p;
    },
    async salir() {
      // solo este equipo: si el dueño entra desde la PC y el celular, salir en uno no cierra el otro
      await sb.auth.signOut({ scope: "local" });
    },
    alPerderSesion(fn) {
      const { data } = sb.auth.onAuthStateChange((evento) => {
        if (evento === "SIGNED_OUT") fn();
      });
      return () => data.subscription.unsubscribe();
    },

    /* ---------------- empresas y cuentas ---------------- */
    async empresas() {
      return todas<Empresa>((a, b) => sb.from("empresas").select("id, nombre, ruc, representante, representante_dni, domicilio").order("nombre").range(a, b));
    },
    async cuentas() {
      return todas<Cuenta>((a, b) => sb.from("cuentas").select("id, empresa_id, nombre, entidad, titular, numero, medio, activa").eq("activa", true).order("nombre").range(a, b));
    },
    async todasLasCuentas() {
      return todas<Cuenta>((a, b) => sb.from("cuentas").select("id, empresa_id, nombre, entidad, titular, numero, medio, activa").order("nombre").range(a, b));
    },
    async guardarEmpresa(e) {
      const limpio = (t?: string | null) => t?.trim() || null;
      const datos = {
        nombre: e.nombre.trim(),
        ruc: limpio(e.ruc),
        representante: limpio(e.representante),
        representante_dni: limpio(e.representante_dni),
        domicilio: limpio(e.domicilio),
      };
      lanzar((e.id ? await sb.from("empresas").update(datos).eq("id", e.id) : await sb.from("empresas").insert(datos)).error);
    },
    async eliminarEmpresa(id) {
      await borrarFila("empresas", id, "La empresa todavía tiene clientes, vehículos, cuentas o contratos. Elimínalos o muévelos a otra empresa primero.");
    },
    async eliminarCuenta(id) {
      await borrarFila("cuentas", id, "Esta cuenta ya tiene pagos registrados. Desactívala en vez de eliminarla, así se conserva el historial.");
    },
    async guardarCuenta(c) {
      const { id, ...resto } = c;
      const datos = { ...resto, nombre: resto.nombre.trim() };
      lanzar((id ? await sb.from("cuentas").update(datos).eq("id", id) : await sb.from("cuentas").insert(datos)).error);
    },

    /* ---------------- vistas ---------------- */
    async estadoClientes() {
      const filas = await todas<EstadoCliente>((a, b) => sb.from("v_estado_cliente").select("*").order("cliente").range(a, b));
      return filas.map(normalizarEstado).sort((a, b) => alfabetico(a.cliente, b.cliente));
    },
    async morosos() {
      const filas = await todas<EstadoCliente>((a, b) =>
        sb.from("v_morosos").select("*").order("semanas_atraso", { ascending: false }).order("deuda", { ascending: false }).range(a, b),
      );
      return filas.map(normalizarEstado);
    },
    async resumenEmpresas() {
      const filas = await todas<ResumenEmpresa>((a, b) => sb.from("v_resumen_empresa").select("*").range(a, b));
      return filas.map((r) => ({
        ...r,
        cobrado_hoy: num(r.cobrado_hoy),
        cobrado_semana: num(r.cobrado_semana),
        esperado_semana: num(r.esperado_semana),
        deuda: num(r.deuda),
      }));
    },
    async usoFotos() {
      return almacen.uso(); // R2 (10 GB) o Supabase Storage (1 GB), según dónde se guarden
    },
    async reportePendiente() {
      const mes = mesAnterior(fechaOperativaLima());
      const [pagos, hecho] = await Promise.all([
        sb.from("pagos").select("id").gte("fecha_pago", mes).lt("fecha_pago", siguienteMes(mes)).limit(1),
        sb.from("reportes_mensuales").select("mes").eq("mes", mes).maybeSingle(),
      ]);
      lanzar(pagos.error);
      lanzar(hecho.error);
      return (pagos.data ?? []).length > 0 && !hecho.data ? mes : null;
    },
    async marcarReporteDescargado(mes) {
      const r = await sb.from("reportes_mensuales").upsert({ mes }, { onConflict: "mes", ignoreDuplicates: true });
      lanzar(r.error);
    },
    async guardarDocumentoContrato(id, documento) {
      lanzar((await sb.rpc("guardar_documento_contrato", { p_contrato_id: id, p_documento: documento })).error);
    },
    async cobranzaSemanal(semanas = 8) {
      const r = await sb.rpc("cobranza_semanal", { p_semanas: semanas });
      lanzar(r.error);
      return ((r.data ?? []) as CobranzaSemana[]).map((f) => ({
        ...f,
        cobrado: num(f.cobrado),
        esperado: num(f.esperado),
        contratos: num(f.contratos),
        nuevos: num(f.nuevos),
      }));
    },

    /* ---------------- clientes ---------------- */
    async clientes() {
      return (await todas<Cliente>((a, b) => sb.from("clientes").select("*").order("nombres").range(a, b))).sort((a, b) => alfabetico(a.nombres, b.nombres));
    },
    async cliente(id) {
      return fila<Cliente>(await sb.from("clientes").select("*").eq("id", id).maybeSingle());
    },
    async guardarCliente(c) {
      const { id, ...resto } = c;
      const datos = { ...resto, nombres: resto.nombres.trim() };
      const r = id
        ? await sb.from("clientes").update(datos).eq("id", id).select().single()
        : await sb.from("clientes").insert(datos).select().single();
      return fila<Cliente>(r) as Cliente;
    },
    async documentos(clienteId) {
      return todas<Documento>((a, b) => sb.from("documentos").select("id, cliente_id, tipo, ruta, contrato_id, moto_id, creado_en").eq("cliente_id", clienteId).order("creado_en").range(a, b));
    },
    async resumenDocumentos() {
      return todas<Pick<Documento, "cliente_id" | "tipo" | "contrato_id" | "moto_id">>((a, b) => sb.from("documentos").select("cliente_id, tipo, contrato_id, moto_id").order("id").range(a, b));
    },
    async agregarDocumento(d) {
      return fila<Documento>(await sb.from("documentos").insert(d).select("id, cliente_id, tipo, ruta, contrato_id, moto_id, creado_en").single()) as Documento;
    },
    async borrarDocumento(id) {
      const doc = fila<Pick<Documento, "ruta">>(await sb.from("documentos").select("ruta").eq("id", id).maybeSingle());
      const r = await sb.from("documentos").delete().eq("id", id).select("id");
      lanzar(r.error);
      if (!r.data?.length) throw new ErrorDatos("SIN_PERMISO", "Solo el administrador o quien subió la foto puede borrarla.");
      if (doc?.ruta) await almacen.borrar("documentos", doc.ruta);
    },

    /* ---------------- motos y contratos ---------------- */
    async motos() {
      return todas<Moto>((a, b) => sb.from("motos").select(COLUMNAS_MOTO).order("placa").range(a, b));
    },
    async marcarDeElvis(clienteId, deElvis) {
      lanzar((await sb.from("clientes").update({ de_elvis: deElvis }).eq("id", clienteId)).error);
    },
    async marcarDeAndres(contratoId, deAndres) {
      // los contratos solo se cambian con funciones de la base (no hay permiso de escritura directa)
      lanzar((await sb.rpc("marcar_contrato_de_andres", { p_contrato_id: contratoId, p_de_andres: deAndres })).error);
    },
    async guardarMoto(m) {
      const { id, ...resto } = m;
      const datos = { ...resto, ...normalizarPlaca(resto.placa, resto.placa_tramite) };
      if (!id && datos.placa) {
        // La placa ya existe: si ese vehículo quedó libre (al cliente anterior se le cerró el contrato), se le registra
        // a este cliente como vehículo nuevo, en el mismo registro. El contrato cerrado del anterior, con su cronograma
        // y sus pagos, no cambia: sigue en su ficha como historial.
        const previo = fila<Moto>(await sb.from("motos").select(COLUMNAS_MOTO).eq("placa", datos.placa).maybeSingle());
        if (previo) {
          await exigirVehiculoLibre(previo, datos.cliente_id ?? null, datos.empresa_id ?? null);
          const r = await sb
            .from("motos")
            .update({ ...datos, archivado: false, archivado_en: null, archivado_motivo: null, contrato_id: datos.contrato_id ?? null })
            .eq("id", previo.id)
            .select(COLUMNAS_MOTO)
            .single();
          return fila<Moto>(r) as Moto;
        }
      }
      const r = id
        ? await sb.from("motos").update(datos).eq("id", id).select(COLUMNAS_MOTO).single()
        : await sb.from("motos").insert(datos).select(COLUMNAS_MOTO).single();
      return fila<Moto>(r) as Moto;
    },    async eliminarMoto(id) {
      await borrarFila("motos", id, "Este vehículo tiene contratos. Elimina o cierra su contrato primero.");
    },
    async eliminarCliente(id) {
      const r = await sb.rpc("eliminar_cliente", { p_cliente_id: id });
      lanzar(r.error);
      const fotos = (r.data ?? {}) as { evidencias?: string[]; documentos?: string[] };
      await Promise.all([borrarFotos("evidencias", fotos.evidencias ?? []), borrarFotos("documentos", fotos.documentos ?? [])]);
    },
    async eliminarContrato(id) {
      // las páginas escaneadas del contrato se borran con el contrato: antes se anotan sus archivos
      const escaneos = await sb.from("documentos").select("ruta").eq("contrato_id", id);
      // react-doctor-disable-next-line server-sequential-independent-await
      const r = await sb.rpc("eliminar_contrato", { p_contrato_id: id });
      lanzar(r.error);
      await Promise.all([
        borrarFotos("evidencias", (r.data ?? []) as string[]),
        borrarFotos("documentos", (escaneos.data ?? []).map((d) => d.ruta as string)),
      ]);
    },
    async guardarCapital(id, c) {
      lanzar(
        (
          await sb.rpc("guardar_capital", {
            p_contrato_id: id,
            p_capital: c.capital,
            p_interes: c.interesPct,
            p_interes_mes: c.interesMes,
            p_gps_mes: c.gpsMes,
            p_fecha_entrega: c.fechaEntrega,
          })
        ).error,
      );
    },
    async editarContrato(id, c) {
      lanzar(
        (
          await sb.rpc("editar_contrato", {
            p_contrato_id: id,
            p_monto_cuota: c.monto_cuota,
            p_nro_cuotas: c.nro_cuotas,
            p_fecha_inicio: c.fecha_inicio,
            p_precio_total: c.precio_total,
            p_inicial: c.inicial,
            p_cuotas_pagadas: c.cuotas_pagadas,
            p_observaciones: c.observaciones,
            ...(c.frecuencia ? { p_frecuencia: c.frecuencia } : {}),
          })
        ).error,
      );
    },
    async convertirAPrestamo(id) {
      lanzar((await sb.rpc("convertir_a_prestamo", { p_contrato_id: id })).error);
    },
    async traspasarContrato(contratoId, clienteNuevoId, motivo) {
      lanzar((await sb.rpc("traspasar_contrato", { p_contrato_id: contratoId, p_cliente_nuevo: clienteNuevoId, p_motivo: motivo })).error);
    },
    async traspasos(clienteId) {
      // el id va dentro del filtro "or": solo se acepta un uuid
      if (!/^[0-9a-f-]{36}$/i.test(clienteId)) return [];
      const r = await sb
        .from("traspasos")
        .select("id, contrato_id, cliente_anterior, cliente_nuevo, nombre_anterior, nombre_nuevo, deuda, motivo, creado_en")
        .or(`cliente_anterior.eq.${clienteId},cliente_nuevo.eq.${clienteId}`)
        .order("creado_en", { ascending: false });
      lanzar(r.error);
      return ((r.data ?? []) as Traspaso[]).map((t) => ({ ...t, deuda: num(t.deuda) }));
    },

    async contratos() {
      const filas = await todas<Contrato>((a, b) => sb.from("contratos").select("*").order("creado_en", { ascending: false }).range(a, b));
      return filas.map(normalizarContrato);
    },
    async archivar(tipo, id, archivar, motivo) {
      lanzar((await sb.rpc("archivar", { p_tipo: tipo, p_id: id, p_archivar: archivar, p_motivo: motivo ?? null })).error);
    },
    async auditoria(f) {
      let q = sb.from("auditoria").select("id, usuario_id, accion, tabla, registro_id, detalle, creado_en").order("creado_en", { ascending: false });
      if (f.tabla) q = q.eq("tabla", f.tabla);
      if (f.usuario_id) q = q.eq("usuario_id", f.usuario_id);
      if (f.desde) q = q.gte("creado_en", `${f.desde}T00:00:00-05:00`);
      if (f.hasta) q = q.lte("creado_en", `${f.hasta}T23:59:59-05:00`);
      const r = await q.range(f.offset ?? 0, (f.offset ?? 0) + (f.limite ?? 100) - 1);
      lanzar(r.error);
      return (r.data ?? []) as Auditoria[];
    },
    async tramitesVencidos() {
      // vehículos que estuvieron en trámite, sus contratos activos y cuáles ya tienen el contrato firmado subido
      const motos = await todas<{ id: string; placa: string | null; color: string | null; tramite_desde: string | null }>((a, b) =>
        sb.from("motos").select("id, placa, color, tramite_desde").not("tramite_desde", "is", null).order("id").range(a, b),
      );
      if (!motos.length) return [];
      const porId = new Map(motos.map((m) => [m.id, m]));
      const contratos = await todas<{ id: string; moto_id: string; cliente_id: string; fecha_entrega: string | null }>((a, b) =>
        sb
          .from("contratos")
          .select("id, moto_id, cliente_id, fecha_entrega")
          .eq("estado", "activo")
          .in("moto_id", [...porId.keys()])
          .order("id")
          .range(a, b),
      );
      if (!contratos.length) return [];
      const [firmados, clientes] = await Promise.all([
        todas<{ contrato_id: string }>((a, b) =>
          sb.from("documentos").select("contrato_id").eq("tipo", "contrato").in("contrato_id", contratos.map((c) => c.id)).order("id").range(a, b),
        ),
        todas<{ id: string; nombres: string }>((a, b) =>
          sb.from("clientes").select("id, nombres").in("id", [...new Set(contratos.map((c) => c.cliente_id))]).order("id").range(a, b),
        ),
      ]);
      const nombre = new Map(clientes.map((c) => [c.id, c.nombres]));
      return tramitesVencidos(
        contratos.map((c) => ({
          contrato_id: c.id,
          cliente_id: c.cliente_id,
          cliente: nombre.get(c.cliente_id) ?? "",
          placa: porId.get(c.moto_id)?.placa ?? null,
          color: porId.get(c.moto_id)?.color ?? null,
          desde: c.fecha_entrega ?? porId.get(c.moto_id)?.tramite_desde ?? null,
        })),
        new Set(firmados.map((d) => d.contrato_id)),
        new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10), // fecha de Lima
      );
    },
    async porInmovilizar() {
      const r = await sb.from("v_morosos").select("contrato_id", { count: "exact", head: true }).eq("inmovilizar", true);
      lanzar(r.error);
      return r.count ?? 0;
    },
    async contratosPorFirmar() {
      // sin traer los contratos completos: ids de los activos llenados, cuántos faltan llenar y cuáles tienen el firmado
      const [llenados, sinLlenar, firmados, clientes, conContrato] = await Promise.all([
        todas<{ id: string }>((a, b) => sb.from("contratos").select("id").eq("estado", "activo").not("documento", "is", null).order("id").range(a, b)),
        sb.from("contratos").select("id", { count: "exact", head: true }).eq("estado", "activo").is("documento", null),
        todas<{ contrato_id: string }>((a, b) => sb.from("documentos").select("contrato_id").eq("tipo", "contrato").not("contrato_id", "is", null).order("id").range(a, b)),
        // clientes nuevos que aún no tienen ningún contrato también cuentan
        todas<{ id: string }>((a, b) => sb.from("clientes").select("id").eq("archivado", false).order("id").range(a, b)),
        todas<{ cliente_id: string }>((a, b) => sb.from("contratos").select("cliente_id").order("id").range(a, b)),
      ]);
      lanzar(sinLlenar.error);
      const conFirma = new Set(firmados.map((d) => d.contrato_id));
      const tienen = new Set(conContrato.map((c) => c.cliente_id));
      return (sinLlenar.count ?? 0) + llenados.filter((c) => !conFirma.has(c.id)).length + clientes.filter((c) => !tienen.has(c.id)).length;
    },
    async contrato(id) {
      const c = fila<Contrato>(await sb.from("contratos").select("*").eq("id", id).maybeSingle());
      return c ? normalizarContrato(c) : null;
    },
    async crearContrato(args) {
      const r = await sb.rpc("crear_contrato", {
        p_cliente_id: args.cliente_id,
        p_moto_id: args.moto_id,
        p_monto_cuota: args.monto_cuota,
        p_nro_cuotas: args.nro_cuotas,
        p_fecha_inicio: args.fecha_inicio,
        p_precio_total: args.precio_total ?? null,
        p_inicial: args.inicial ?? null,
        ...(args.cuotas_pagadas ? { p_cuotas_pagadas: args.cuotas_pagadas } : {}),
        // semanal es el valor por defecto en la base: solo se manda cuando es otra
        ...(args.frecuencia && args.frecuencia !== "semanal" ? { p_frecuencia: args.frecuencia } : {}),
      });
      lanzar(r.error);
      return String(r.data);
    },
    async crearPrestamo(args) {
      const r = await sb.rpc("crear_prestamo", {
        p_cliente_id: args.cliente_id,
        p_empresa_id: args.empresa_id,
        p_monto_cuota: args.monto_cuota,
        p_nro_cuotas: args.nro_cuotas,
        p_fecha_inicio: args.fecha_inicio,
        p_precio_total: args.precio_total ?? null,
        p_inicial: args.inicial ?? null,
        p_capital: args.capital ?? null,
        p_interes_pct: args.interes_pct ?? null,
        p_interes_mes: args.interes_mes ?? null,
        p_gps_mes: args.gps_mes ?? null,
        ...(args.cuotas_pagadas ? { p_cuotas_pagadas: args.cuotas_pagadas } : {}),
        ...(args.observaciones ? { p_observaciones: args.observaciones } : {}),
        ...(args.frecuencia && args.frecuencia !== "semanal" ? { p_frecuencia: args.frecuencia } : {}),
      });
      lanzar(r.error);
      return String(r.data);
    },
    async cuotas(contratoId) {
      const filas = await todas<Cuota>((a, b) => sb.from("cuotas").select("*").eq("contrato_id", contratoId).order("numero").range(a, b));
      return filas.map(normalizarCuota);
    },
    async cerrarContrato(contratoId, motivo) {
      lanzar((await sb.rpc("cerrar_contrato", { p_contrato_id: contratoId, p_motivo: motivo })).error);
    },
    async importarCliente(f) {
      const r = await sb.rpc("importar_cliente", {
        p_fila: {
          empresa: f.empresa,
          nombres: f.nombres,
          dni: f.dni,
          celular: f.celular,
          direccion: f.direccion,
          referencia: f.referencia,
          tipo: f.tipo,
          placa: f.placa,
          marca: f.marca,
          color: f.color,
          cuota: f.cuota,
          nro_cuotas: f.nro_cuotas,
          fecha_inicio: f.fecha_inicio,
          frecuencia: f.frecuencia,
          cuotas_pagadas: f.cuotas_pagadas,
          ultimo_pago: f.ultimo_pago,
          observaciones: f.observaciones,
          precio: f.precio ?? null,
          inicial: f.inicial ?? null,
        },
      });
      lanzar(r.error);
      return String(r.data);
    },

    /* ---------------- pagos ---------------- */
    async pagos(filtro) {
      const filas = await todas<PagoConPerfil>((a, b) => {
        let q = sb
          .from("pagos")
          .select("id, contrato_id, monto, fecha_pago, medio, cuenta_id, nro_operacion, foto_ruta, foto_hash, registrado_por, creado_en, anulado, motivo_anulacion, cuotas_anteriores, entidad_origen, nota, perfil:perfiles!pagos_registrado_por_fkey(nombre)")
          .order("fecha_pago", { ascending: false })
          .order("creado_en", { ascending: false });
        if (filtro?.contrato_id) q = q.eq("contrato_id", filtro.contrato_id);
        if (filtro?.desde) q = q.gte("fecha_pago", filtro.desde);
        if (filtro?.hasta) q = q.lte("fecha_pago", filtro.hasta);
        if (filtro?.incluir_anulados === false) q = q.eq("anulado", false);
        return q.range(a, b);
      });
      return filas.map(({ perfil, ...p }) => ({ ...p, monto: num(p.monto), registrado_por_nombre: perfil?.nombre ?? "" }));
    },
    async registrarPago(args) {
      const r = await sb.rpc("registrar_pago", {
        p_contrato_id: args.contrato_id,
        p_monto: args.monto,
        p_fecha_pago: args.fecha_pago,
        p_medio: args.medio,
        p_cuenta_id: args.cuenta_id,
        p_nro_operacion: args.nro_operacion,
        p_foto_ruta: args.foto_ruta,
        p_foto_hash: args.foto_hash,
      });
      lanzar(r.error);
      const d = (Array.isArray(r.data) ? r.data[0] : r.data) as RegistrarPagoResultado;
      // de qué entidad pagó (si no es una de las cuentas): el pago ya quedó registrado, esto solo lo anota
      if (args.entidad_origen?.trim()) await sb.rpc("anotar_entidad_pago", { p_pago_id: d.pago_id, p_entidad: args.entidad_origen.trim() });
      // efectivo: la nota de quién cobró en caja o quién lo sube (el pago ya quedó registrado, esto solo la anota)
      if (args.medio === "efectivo" && args.nota?.trim()) await sb.rpc("anotar_nota_pago", { p_pago_id: d.pago_id, p_nota: args.nota.trim() });
      return { pago_id: d.pago_id, cuotas_cubiertas: d.cuotas_cubiertas ?? [] };
    },
    async registrarPagoAnterior(args) {
      const r = await sb.rpc("registrar_pago_anterior", {
        p_contrato_id: args.contrato_id,
        p_cuotas: args.cuotas,
        p_fecha_pago: args.fecha_pago,
        p_medio: args.medio,
        p_cuenta_id: args.cuenta_id,
        p_nro_operacion: args.nro_operacion,
        p_foto_ruta: args.foto_ruta,
        p_foto_hash: args.foto_hash,
      });
      lanzar(r.error);
      return r.data as string;
    },
    async cancelarAnticipado(args) {
      const r = await sb.rpc("cancelar_anticipado", {
        p_contrato_id: args.contrato_id,
        p_monto: args.monto,
        p_fecha_pago: args.fecha_pago,
        p_medio: args.medio,
        p_cuenta_id: args.cuenta_id,
        p_nro_operacion: args.nro_operacion,
        p_foto_ruta: args.foto_ruta,
        p_foto_hash: args.foto_hash,
      });
      lanzar(r.error);
      return r.data as string;
    },
    async anularPago(pagoId, motivo) {
      lanzar((await sb.rpc("anular_pago", { p_pago_id: pagoId, p_motivo: motivo })).error);
    },
    async editarFechaPago(pagoId, fecha) {
      lanzar((await sb.rpc("editar_fecha_pago", { p_pago_id: pagoId, p_fecha: fecha })).error);
    },
    async editarPago(pagoId, monto, fecha) {
      lanzar((await sb.rpc("editar_pago", { p_pago_id: pagoId, p_monto: monto, p_fecha: fecha })).error);
    },
    async editarComprobantePago(args) {
      lanzar(
        (
          await sb.rpc("editar_comprobante_pago", {
            p_pago_id: args.pago_id,
            p_medio: args.medio,
            p_cuenta_id: args.cuenta_id,
            p_nro_operacion: args.nro_operacion,
            p_entidad_origen: args.entidad_origen,
            p_foto_ruta: args.foto_ruta,
            p_foto_hash: args.foto_hash,
          })
        ).error,
      );
    },
    async marcarRecordatorio(contratoId) {
      lanzar((await sb.rpc("marcar_recordatorio", { p_contrato_id: contratoId })).error);
    },
    async buscarPorOperacion(nro) {
      const r = await sb.rpc("buscar_pago_operacion", { p_nro: nro });
      lanzar(r.error);
      return ((r.data ?? []) as PagoOperacion[]).map((p) => ({ ...p, monto: num(p.monto) }));
    },
    async buscarClientePorOperacion(nro) {
      const r = await sb.rpc("buscar_cliente_operacion", { p_nro: nro });
      lanzar(r.error);
      return ((r.data ?? []) as ClienteOperacion[]).map((p) => ({ ...p, monto: num(p.monto) }));
    },

    /* ---------------- consulta pública ---------------- */
    async consultaPublica(dni) {
      const r = await sb.rpc("consulta_publica", { p_dni: dni.trim() });
      lanzar(r.error);
      const d = r.data as ConsultaPublica | null;
      if (!d?.contratos?.length) return null;
      return {
        nombre: d.nombre,
        contratos: d.contratos.map((k) => ({
          ...k,
          cuota: num(k.cuota),
          total: num(k.total),
          pagado: num(k.pagado),
          saldo: num(k.saldo),
          deuda: num(k.deuda),
          semanas_atraso: num(k.semanas_atraso),
          proxima_monto: k.proxima_monto == null ? null : num(k.proxima_monto),
          pagos: (k.pagos ?? []).map((x) => ({ ...x, monto: num(x.monto), saldo: num(x.saldo) })),
        })),
      };
    },

    /* ---------------- usuarios ---------------- */
    async usuarios() {
      return (await todas<Perfil>((a, b) => sb.from("perfiles").select("*").order("nombre").range(a, b))).sort((a, b) => alfabetico(a.nombre, b.nombre));
    },
    async crearUsuario(u) {
      await funcionUsuarios({ accion: "crear", ...u }, "No se pudo crear el usuario.");
    },
    async editarUsuario(id, cambios) {
      await funcionUsuarios({ accion: "editar", id, ...cambios }, "No se pudo guardar el cambio.");
    },
    async cambiarMiClave(clave) {
      if (clave.length < 6) throw new ErrorDatos("CLAVE", "La contraseña debe tener al menos 6 caracteres.");
      const { error } = await sb.auth.updateUser({ password: clave });
      if (!error) return;
      const m = error.message;
      if (/different|same/i.test(m)) throw new ErrorDatos("CLAVE", "La nueva contraseña debe ser distinta de la actual.");
      if (/weak|pwned|characters/i.test(m)) throw new ErrorDatos("CLAVE", "Esa contraseña es muy fácil de adivinar. Usa una más larga, con letras y números.");
      if (/reauth|session|jwt|expired/i.test(m)) throw new ErrorDatos("CLAVE", "Tu sesión es antigua: sal, vuelve a ingresar y cambia la contraseña de nuevo.");
      throw new ErrorDatos("CLAVE", "No se pudo cambiar la contraseña. Inténtalo otra vez.");
    },
    async soyDueno() {
      const r = await sb.rpc("es_dueno");
      return r.data === true;
    },
    async actualizarUsuario(id, cambios) {
      lanzar((await sb.rpc("actualizar_usuario", { p_id: id, p_rol: cambios.rol ?? null, p_activo: cambios.activo ?? null })).error);
    },

    /* ---------------- archivos ---------------- */
    async subirArchivo(bucket, ruta, archivo) {
      await almacen.subir(bucket, ruta, archivo);
    },
    async borrarArchivo(bucket, ruta) {
      await almacen.borrar(bucket, ruta);
    },
    async urlArchivo(bucket, ruta) {
      if (!ruta) return null;
      return almacen.url(bucket, ruta);
    },
  };
}
