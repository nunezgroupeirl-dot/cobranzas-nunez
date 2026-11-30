-- Consulta pública: devolver el tipo de cada vehículo (Mototaxi, Auto...) para contarlos por tipo.
-- Pegar todo en Supabase > SQL Editor y presionar Run. Solo agrega un dato; no borra nada.

create or replace function public.consulta_publica_datos(p_dni text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  -- Un cliente puede tener varias motos: se devuelven TODOS sus contratos activos.
  -- El nombre sale reservado ("Rosa Q. H."): el cliente se reconoce y un extraño
  -- que pruebe DNIs al azar no obtiene el nombre completo.
  -- El cliente NO ve su cronograma (eso es solo del dueño): ve lo que debe hoy, lo que le falta en total,
  -- cuándo y cuánto es su próximo pago, y sus últimos pagos con el saldo que le quedó después de cada uno.
  with cliente as (
    select cl.id, cl.nombres
    from public.clientes cl
    where upper(p_dni) ~ '^[A-Z0-9]{5,12}$' and cl.dni = upper(p_dni)
  ),
  contratos as (
    select co.id, co.monto_cuota, co.frecuencia, co.creado_en, co.nro_cuotas,
           case when co.tipo = 'prestamo' then 'PRÉSTAMO' else m.placa end as placa, m.placa_tramite,
           case when co.tipo = 'prestamo' then null else m.tipo end as tipo_vehiculo,
           (select sum(cu.monto) from public.cuotas cu where cu.contrato_id = co.id) as total,
           (select sum(cu.monto_pagado) from public.cuotas cu where cu.contrato_id = co.id) as pagado
    from cliente c
    join public.contratos co on co.cliente_id = c.id and co.estado = 'activo'
    left join public.motos m on m.id = co.moto_id   -- un préstamo no tiene vehículo
  )
  select jsonb_build_object(
    'nombre', (
      select string_agg(case when t.n = 1 then t.palabra else left(t.palabra, 1) || '.' end, ' ' order by t.n)
      from cliente c, regexp_split_to_table(trim(c.nombres), '\s+') with ordinality as t(palabra, n)
    ),
    'contratos', (
      select jsonb_agg(jsonb_build_object(
        'placa', k.placa,
        'tipo_vehiculo', k.tipo_vehiculo,
        'cuota', k.monto_cuota,
        'frecuencia', k.frecuencia,
        'nro_cuotas', k.nro_cuotas,
        'tramite', coalesce(k.placa_tramite, false),
        'total', coalesce(k.total, 0),
        'pagado', coalesce(k.pagado, 0),
        'saldo', coalesce(k.total, 0) - coalesce(k.pagado, 0),
        'deuda', coalesce((select sum(cu.monto - cu.monto_pagado) from public.cuotas cu where cu.contrato_id = k.id and cu.estado = 'vencida'), 0),
        'semanas_atraso', (select count(*) from public.cuotas cu where cu.contrato_id = k.id and cu.estado = 'vencida'),
        'proxima_fecha', (select min(cu.fecha_vencimiento) from public.cuotas cu where cu.contrato_id = k.id and cu.estado = 'pendiente'),
        'proxima_monto', (select cu.monto - cu.monto_pagado from public.cuotas cu where cu.contrato_id = k.id and cu.estado = 'pendiente' order by cu.numero limit 1),
        'pagos', coalesce((
          select jsonb_agg(jsonb_build_object('fecha', x.fecha_pago, 'monto', x.monto, 'saldo', x.saldo) order by x.fecha_pago desc, x.creado_en desc)
          from (
            select p.fecha_pago, p.monto, p.creado_en,
                   -- saldo que quedó después de este pago = saldo de hoy + lo pagado después de él
                   (coalesce(k.total, 0) - coalesce(k.pagado, 0))
                     + coalesce(sum(p.monto) over (order by p.fecha_pago desc, p.creado_en desc rows between unbounded preceding and 1 preceding), 0) as saldo
            from public.pagos p
            where p.contrato_id = k.id and not p.anulado
            order by p.fecha_pago desc, p.creado_en desc
            limit 12
          ) x), '[]'::jsonb)
      ) order by k.creado_en)
      from contratos k
    )
  )
  where exists (select 1 from contratos);
$$;
