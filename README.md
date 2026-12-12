# Cobranzas Nuñez

Sistema web de cobranzas para financiamiento de vehículos (mototaxi, lineal, scooter, auto, camioneta, combi, minivan) con cuotas diarias, semanales, quincenales o mensuales. Reemplaza los cuadernos: clientes, vehículos, contratos con cronograma automático, pagos con foto del comprobante, semáforo de morosos, panel del dueño y consulta pública por DNI.

| | |
|---|---|
| **Frontend** | Next.js 15 (export estático) · React 19 · TypeScript · Tailwind CSS 4 |
| **Base de datos** | Supabase: PostgreSQL + Auth + Storage + 1 Edge Function |
| **Hosting** | Cloudflare Pages (carpeta `out/`) + Worker de fotos con R2 (`fotos/`) + Worker de mantenimiento (`keep-alive/`) |

## Pantallas

| Ruta | Qué hace | Quién |
|---|---|---|
| `/login` | Ingreso | Todos |
| `/clientes` · `/clientes/nuevo` · `/clientes/ficha?id=` · `/clientes/editar?id=` | Lista con semáforo e icono del vehículo. Alta y edición en un solo formulario: datos, uno o varios vehículos (placa o **placa en trámite**), cronograma y al final las fotos (DNI o carné por ambas caras, PDF con vista previa, abrir y descargar). Un cliente sin contrato queda en datos pendientes. Un préstamo o contrato **pagado completo** queda como historial en la ficha y su cronograma ya no se edita: si el cliente sigue con la empresa, se le registra uno **nuevo** con *+ Nuevo préstamo* o *+ Nuevo vehículo y contrato* (en la ficha). **Pasar un vehículo a otra persona:** se le cierra el contrato al cliente (*Ver contrato → Cerrar contrato*; su cronograma y pagos quedan en su ficha) y luego se registra la misma placa en la otra persona: pasa a ella como vehículo nuevo, con contrato y cronograma desde cero, en la misma empresa | Administradores |
| `/contratos` · `/contratos/nuevo` · `/contratos/ver?id=` · `/contratos/documento?id=` | Vehículos y contratos (diarios, semanales, quincenales o mensuales, hasta 1000 cuotas), cronograma con el comprobante de cada pago y de las cuotas del cuaderno; **pasarela del contrato** (5 pasos, todo obligatorio: la plantilla sale llenada y solo quedan las firmas y huellas), plantilla en blanco, hojas firmadas escaneadas y su reimpresión | Administradores |
| `/pendientes` | **Datos pendientes** (pestañas *Cliente y vehículo* y *Contratos*, con aviso en el menú): de cada cliente o contrato activo, qué le falta (DNI, celular, dirección, ubicación, fotos, placa, ficha técnica, contrato llenado o firmado, notas del cuaderno por revisar), con filtros, botones para completar y Excel | Administradores |
| `/pagos/nuevo` | Lista de clientes con buscador y registrar un pago con foto del comprobante; el monto empieza con la cuota. El trabajador ve solo nombre, placa (o *Placa en trámite* o *Préstamo*), empresa, la cuota y la fecha del último pago ("✓ hoy" en verde, para ver a quién ya le registró): sin cronograma, deuda ni semáforo. Pantalla de inicio del **cajero de oficina** | Administradores y trabajadores |
| `/pagos` | Historial de pagos (anular, filtrar por fechas) | Administradores |
| `/morosos` | ¿Quién no paga? Con dirección y “Cómo llegar”, copiar para WhatsApp y Excel. Pantalla de inicio del **cobrador de ruta** | Administradores y trabajadores |
| `/panel` | Panel del dueño: ingresos por día, semana, mes y año con medio de pago y cuenta; cobrado contra esperado; ingresado y por cobrar por empresa | **Solo el dueño** (otro administrador no lo ve ni recibe sus datos) |
| `/reportes` | Reporte mensual (resumen, pagos y clientes) y Excel de clientes y de pagos por fechas. Desde el día 1 de cada mes el dueño ve un aviso fijo hasta descargar el reporte del mes anterior | Administradores |
| `/usuarios` | Crear trabajadores con su puesto (**cajero de oficina** o **cobrador de ruta**), nombre, correo y contraseña; cambiarles puesto, nombre o contraseña; desactivarlos; cambiar la contraseña propia. Solo el dueño nombra o quita administradores | Administradores |
| `/importar` | Cargar clientes desde la plantilla Excel (DNI y placa opcionales; frecuencia semanal, quincenal o mensual; precio e inicial opcionales). Una fila ya importada se rechaza sola | Administradores |
| `/historico` | Cada vehículo con todos sus contratos (pagando, terminados, cerrados), incluso de archivados | Administradores |
| `/archivados` | Clientes y vehículos que ya no están en la empresa: se ocultan de las listas sin borrar su historia, y se pueden recuperar | Administradores |
| `/auditoria` | Quién registró cada pago, quién creó o cambió clientes, vehículos y contratos, y cuándo | Administradores |
| `/configuracion` | Agregar, editar y eliminar empresas y cuentas de cobro | Administradores |
| `/consulta` · `/qr` | El cliente consulta su deuda con su DNI · hoja con el QR | Público |

## Reglas del negocio

- **Colores:** negro y dorado del logo. El dorado oscuro es el color de los botones; verde, ámbar y rojo solo se usan para el semáforo del cliente.

- **Semáforo:** verde al día · amarillo 1 a 3 semanas de atraso · rojo 4 o más.
- Cada pago se aplica a la **cuota pendiente más antigua** y guarda la fecha real de pago.
- Todo pago lleva **foto**: captura o boucher si es Yape, Plin o banco; si es **efectivo**, una foto del cliente tomada con la cámara al recibir el dinero. No se acepta un **n.º de operación** ni una **imagen** ya registrados.
- Si un pago se registró con un error, **el dueño** lo corrige desde el boucher de la cuota: *Corregir pago* (monto y fecha) y *Cambiar captura o medio de pago* (captura, medio, cuenta destino, n.º de operación y entidad; función `editar_comprobante_pago`). La captura anterior no se borra y la auditoría guarda el antes y el después.
- Sin mora: la cuota es fija. Un administrador puede calcularla con **capital e interés** (no lo ve el cliente). Un contrato pagado completo pasa a **terminado**.
- El día cambia a **medianoche** (hora de Lima).

Las reglas viven en la base de datos (`supabase/esquema.sql`). `src/lib/supabase/reglas.ts` y `simulado.ts` son una copia **solo para el modo de prueba** (sin `.env.local`); si se cambia una regla en la base, hay que cambiarla también ahí.

## Ubicación de los clientes

Cada cliente tiene dirección escrita y, opcional, su ubicación en Google Maps: al editar el cliente se toca “Usar mi ubicación” estando en su casa, o se pega el enlace de Google Maps que él mismo comparta por WhatsApp. La ficha muestra el mapa y “¿Quién no paga?” tiene el botón **Cómo llegar**. No usa llave de Google.

## Seguridad

- **Administradores.** Puede haber varios (hoy el dueño y Elvis). Solo el **dueño** (la cuenta `correo_dueno()` en `esquema.sql`) nombra o quita administradores; un administrador no puede quitarle el puesto al dueño. Los administradores anulan pagos, cierran contratos, crean usuarios, importan, configuran y ven reportes, histórico, archivados y auditoría. El **Panel del dueño** es solo del dueño: la base (`v_resumen_empresa`, `cobranza_semanal`, `uso_fotos`) solo le entrega esos datos a `es_dueno()`. Lo garantiza la base de datos (`es_admin()`, `es_dueno()`, disparadores y RLS), no solo la pantalla.
- **Trabajadores** (cajero de oficina o cobrador de ruta): registran pagos y ven ¿Quién no paga?; no entran a Clientes ni a la ficha (cronograma, fotos y documentos) y no crean ni editan clientes, vehículos ni contratos. Ocultar el cronograma y la deuda en *Registrar pago* es de la pantalla: la base les sigue entregando esos datos porque ¿Quién no paga? los usa. Solo registran pagos con fecha de hoy o de **hasta 7 días atrás**; uno más antiguo lo registra un administrador (lo impide `registrar_pago`).
- **RLS en todas las tablas.** El frontend solo lleva la llave pública (anon). Lo que cada usuario puede ver o cambiar lo decide la base de datos.
- Pagos, contratos y cuotas **no se escriben directo**: solo con `registrar_pago`, `crear_contrato`, `anular_pago` y `cerrar_contrato`.
- **El dueño tiene CRUD de todo:** empresas, cuentas, clientes, motos y contratos se pueden crear, editar y eliminar. Borrar algo con datos ligados (una empresa con clientes, una cuenta con pagos, una moto con contrato) lo impide la base de datos. Eliminar un cliente o un contrato pide escribir su DNI o placa y borra también sus pagos y fotos.
- Fotos **privadas** en Cloudflare R2 (o Supabase Storage si no se configura R2), visibles solo con enlace firmado de 1 hora. El Worker `fotos/` valida la sesión de Supabase en cada subida o borrado.
- La tabla `auditoria` la llenan disparadores: guarda quién creó, cambió o archivó cada cliente, vehículo, contrato, pago, documento y usuario. Nadie la puede editar ni borrar desde la app.
- Todo el tráfico va por **HTTPS** (Cloudflare + Supabase) con cabeceras de seguridad (`public/_headers`).
- Datos personales (DNI, dirección, celular): Ley 29733. La consulta pública solo muestra nombre abreviado, placa, deuda y cronograma, y tiene un **límite de 10 consultas cada 10 minutos por conexión** (`consulta_publica` → `consulta_intentos`) para que nadie pruebe DNI en masa.

## Desarrollo

Requisitos: Node.js 20 o superior.

```bash
npm install
npm run dev          # http://localhost:3000
```

Sin `.env.local`, la app arranca en **modo prueba** con datos falsos guardados en el navegador (`admin@prueba.pe` / `admin123`, cajero `cobrador@prueba.pe` / `cobrador123`, cobrador de ruta `ruta@prueba.pe` / `ruta123`).

Para usar Supabase: copia `.env.example` como `.env.local` y pega la **Project URL** y la llave **anon**. Nunca la `service_role`.

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run check` | Tipos + ESLint + build (antes de cada push) |
| `npm run build` | Genera el sitio estático en `out/` |
| `npm run preview` | Sirve `out/` en local |

## Cómo subir cambios sin romper la app en uso

`main` es producción: cada push a `main` lo publica Cloudflare Pages al instante.

1. Trabajar en una **rama** (`mejoras-…`), nunca directo en `main`.
2. Al publicar la rama, Cloudflare arma una **vista previa** con su propia dirección (`<rama>.<proyecto>.pages.dev`). Si en Cloudflare las variables de Supabase también están puestas para *Preview*, la vista previa usa la base real: probar sin registrar pagos de prueba. Si no lo están, arranca en modo prueba con datos falsos.
3. GitHub corre la **revisión automática** (`.github/workflows/revision.yml`: tipos + ESLint + build) en cada push. Unir a `main` solo con ✓.
4. Si el cambio toca la base (`esquema.sql`): aplicar la migración en Supabase **antes** de unir a `main`, y que no rompa la versión que está en línea (agregar columnas o funciones nuevas, no quitar ni renombrar las que se usan).
5. Unir la rama a `main` (pull request o merge) y revisar la app publicada.

## Despliegue

**1. Supabase**
1. Nuevo proyecto, región **São Paulo**.
2. **SQL Editor** → pega todo `supabase/esquema.sql` → **Run**. Se puede volver a ejecutar sin perder datos.
3. **Authentication → Sign In / Providers** → desactiva **Allow new users to sign up**.
4. **Authentication → Users → Add user** con el correo del dueño y **Auto Confirm User**. Queda como administrador automáticamente.
5. **Edge Functions** → función `usuarios` con `supabase/functions/usuarios/index.ts`.
6. **Database → Settings → SSL Configuration** → activa **Enforce SSL on incoming connections**.
7. Plan **Pro** antes del uso real (fotos, respaldos diarios, sin pausas).

**2. Cloudflare Pages**
- Conectar el repositorio. Preset **Next.js (Static HTML Export)**, build `npm run build`, salida `out`.
- Variables: `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- Luego, en Supabase → **Authentication → URL Configuration → Site URL**: la dirección de Cloudflare.

**3. Fotos en Cloudflare R2 (10 GB gratis)**
- **R2 Object Storage → Create bucket** → `cobranzas-nunez-fotos` (privado).
- **Workers & Pages → Create → Worker** `cobranzas-nunez-fotos` → pega `fotos/index.js`.
- **Settings → Bindings → R2 bucket**: nombre `FOTOS`, bucket `cobranzas-nunez-fotos`.
- Variables: `SUPABASE_URL`, `SUPABASE_ANON_KEY` y el secreto `FIRMA_SECRETA` (texto largo al azar).
- En Pages agrega `NEXT_PUBLIC_FOTOS_URL` = dirección del Worker y vuelve a publicar.

**4. Keep-alive (solo si Supabase está en plan gratis)**
Worker aparte que hace una consulta liviana cada 6 horas para que el proyecto no se pause:
- **Workers & Pages → Create → Worker** → pega `keep-alive/index.js`.
- Variables: `SUPABASE_URL` (texto) y `SUPABASE_ANON_KEY` (secreto).
- **Settings → Trigger events → Cron Triggers** → `0 */6 * * *`.
- O desde `keep-alive/`: `npx wrangler deploy` y `npx wrangler secret put SUPABASE_ANON_KEY`.

## Estructura

```
supabase/esquema.sql          toda la base de datos: tablas, reglas, vistas, RLS, storage, datos iniciales
supabase/functions/usuarios/  Edge Function para crear usuarios
fotos/                        Worker de Cloudflare que guarda las fotos en R2 con los mismos permisos
keep-alive/                   Worker de Cloudflare que evita la pausa de Supabase (plan gratis)
public/plantilla-clientes.xlsx plantilla para importar clientes
src/app/(app)/…               pantallas con sesión
src/app/login, consulta, qr   pantallas sin sesión
src/components/               componentes de interfaz, menú y PDF del cronograma
src/lib/supabase/datos.ts     interfaz única de datos (getDatos): real.ts o modo prueba
```
