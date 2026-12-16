-- DEMO: Meta mensual de servicios del prestador.
-- Requisitos: PostgreSQL; ejecutar antes la estructura, los datos semilla y
-- metas_mensuales_tabla.sql. Ejecutar este archivo completo una sola vez.
--
-- Acceso demo:
--   Prestador: telefono 69001122, clave Prestador2026!
--   Cliente:   telefono 69001133, clave Cliente2026!
--
-- Datos creados: 3 servicios finalizados en octubre (sin meta),
-- 5 en noviembre (meta 5) y 6 finalizados + 1 en curso en diciembre (meta 8).
-- El servicio en curso no suma. Las fechas se evalúan en hora de Bolivia.

DO $$
DECLARE
  v_prestador  bigint;
  v_cliente    bigint;
  v_categoria  bigint;
  v_zona       bigint;
  v_solicitud  bigint;
  v_cotizacion bigint;
  v_servicio   bigint;
  v_n          int := 0;
  r            record;
BEGIN
  IF to_regclass('public.metas_mensuales_trabajador') IS NULL THEN
    RAISE EXCEPTION 'Falta la tabla metas_mensuales_trabajador. Ejecuta primero database/scripts/metas_mensuales_tabla.sql.';
  END IF;

  IF EXISTS (SELECT 1 FROM usuarios WHERE telefono IN ('69001122', '69001133')) THEN
    RAISE EXCEPTION 'Los usuarios de prueba ya existen (69001122 / 69001133). No vuelvas a ejecutar este demo.';
  END IF;

  SELECT id INTO v_categoria FROM categorias WHERE activa ORDER BY id LIMIT 1;
  SELECT id INTO v_zona      FROM zonas      WHERE activa ORDER BY id LIMIT 1;
  IF v_categoria IS NULL OR v_zona IS NULL THEN
    RAISE EXCEPTION 'Faltan una categoría y una zona activas en los catálogos.';
  END IF;

  INSERT INTO usuarios (nombre_completo, telefono, password_hash)
  VALUES ('Carlos Mamani', '69001122',
          'scrypt:a1b2c3d4e5f60718293a4b5c6d7e8f90:d1af06ff0084d09e4a9915da49b5e09cfecd89ff64368f63b7d4f0407977c1b832457ec965bce832e7346e8ee323b04e347250a7bff38143ec6c3d7edcf08b69')
  RETURNING id INTO v_prestador;

  INSERT INTO usuarios (nombre_completo, telefono, password_hash)
  VALUES ('Lucía Fernández', '69001133',
          'scrypt:0f1e2d3c4b5a69788796a5b4c3d2e1f0:f4225e93c22c343e6942420ee68409cf53978c98e39847566b49d9b4d2587b56c723f4f24c770dc94e2731b6e3250539026a5d97a293100078c05bea2d46ff28')
  RETURNING id INTO v_cliente;

  INSERT INTO usuario_roles (usuario_id, rol_id)
  SELECT v_prestador, id FROM roles WHERE codigo IN ('CLIENTE', 'TRABAJADOR');
  INSERT INTO usuario_roles (usuario_id, rol_id)
  SELECT v_cliente, id FROM roles WHERE codigo = 'CLIENTE';

  INSERT INTO perfiles_trabajador (usuario_id, zona_base_id, descripcion, estado_verificacion, disponible)
  VALUES (v_prestador, v_zona,
          'Técnico con 8 años de experiencia en reparaciones del hogar. Demo de metas mensuales.',
          'aprobado', true);
  INSERT INTO trabajador_categorias (trabajador_id, categoria_id)
  VALUES (v_prestador, v_categoria);
  INSERT INTO trabajador_zonas_cobertura (trabajador_id, zona_id)
  VALUES (v_prestador, v_zona);

  FOR r IN
    SELECT * FROM (VALUES
      ('Cambio de llave de lavamanos',       'finalizado', TIMESTAMPTZ '2026-10-06 10:00:00-04'),
      ('Instalación de ventilador de techo', 'finalizado', TIMESTAMPTZ '2026-10-14 15:30:00-04'),
      ('Reparación de puerta de ropero',     'finalizado', TIMESTAMPTZ '2026-10-27 09:45:00-04'),
      ('Pintura de habitación pequeña',      'finalizado', TIMESTAMPTZ '2026-11-04 11:00:00-04'),
      ('Cambio de tomacorrientes',           'finalizado', TIMESTAMPTZ '2026-11-10 16:15:00-04'),
      ('Destape de cañería de cocina',       'finalizado', TIMESTAMPTZ '2026-11-18 08:40:00-04'),
      ('Armado de estante de madera',        'finalizado', TIMESTAMPTZ '2026-11-25 14:00:00-04'),
      ('Reparación urgente de tubería',      'finalizado', TIMESTAMPTZ '2026-11-30 22:00:00-04'),
      ('Instalación de lámpara de pared',    'finalizado', TIMESTAMPTZ '2026-12-01 00:30:00-04'),
      ('Reparación de grifo de cocina',      'finalizado', TIMESTAMPTZ '2026-12-03 10:15:00-04'),
      ('Cambio de cerradura de entrada',     'finalizado', TIMESTAMPTZ '2026-12-05 16:40:00-04'),
      ('Instalación de calefón eléctrico',   'finalizado', TIMESTAMPTZ '2026-12-09 09:00:00-04'),
      ('Reparación de persiana',             'finalizado', TIMESTAMPTZ '2026-12-12 14:20:00-04'),
      ('Mantenimiento de bomba de agua',     'finalizado', TIMESTAMPTZ '2026-12-15 11:05:00-04'),
      ('Impermeabilización de terraza',      NULL,         NULL::timestamptz)
    ) AS t(titulo, estado, fin)
  LOOP
    v_n := v_n + 1;

    INSERT INTO solicitudes_servicio
      (cliente_id, categoria_id, zona_id, modalidad, titulo, descripcion, urgente, recargo_urgencia_pct)
    VALUES
      (v_cliente, v_categoria, v_zona, 'publica', r.titulo, 'Servicio de prueba: ' || r.titulo, false, 0)
    RETURNING id INTO v_solicitud;

    INSERT INTO cotizaciones
      (solicitud_id, trabajador_id, monto_mano_obra, monto_materiales, materiales_incluidos,
       costo_transporte, requiere_visita, monto_estimado_total)
    VALUES
      (v_solicitud, v_prestador, 100 + v_n * 10, 0, false, 0, false, 100 + v_n * 10)
    RETURNING id INTO v_cotizacion;

    INSERT INTO servicios (solicitud_id, cotizacion_id, cliente_id, trabajador_id)
    VALUES (v_solicitud, v_cotizacion, v_cliente, v_prestador)
    RETURNING id INTO v_servicio;

    UPDATE cotizaciones
       SET estado = 'seleccionada', decidida_en = NOW()
     WHERE id = v_cotizacion;
    UPDATE solicitudes_servicio
       SET estado = 'contratada', actualizada_en = NOW()
     WHERE id = v_solicitud;

    IF r.estado = 'finalizado' THEN
      UPDATE servicios
         SET estado = 'finalizado', finalizado_en = r.fin, actualizado_en = NOW()
       WHERE id = v_servicio;
    END IF;
  END LOOP;

  INSERT INTO metas_mensuales_trabajador (trabajador_id, anio, mes, meta_servicios)
  VALUES (v_prestador, 2026, 11, 5),
         (v_prestador, 2026, 12, 8);

  RAISE NOTICE 'Demo listo. Prestador id=%, cliente id=%, servicios creados=%',
    v_prestador, v_cliente, v_n;
END $$;

-- Verificación: noviembre 5/5, diciembre 6/8 y octubre sin meta.
SELECT to_char(s.finalizado_en AT TIME ZONE 'America/La_Paz', 'YYYY-MM') AS mes_bolivia,
       count(*) AS finalizados,
       max(m.meta_servicios) AS meta
FROM servicios s
JOIN usuarios u ON u.id = s.trabajador_id AND u.telefono = '69001122'
LEFT JOIN metas_mensuales_trabajador m
       ON m.trabajador_id = s.trabajador_id
      AND m.anio = EXTRACT(YEAR FROM s.finalizado_en AT TIME ZONE 'America/La_Paz')
      AND m.mes = EXTRACT(MONTH FROM s.finalizado_en AT TIME ZONE 'America/La_Paz')
WHERE s.estado = 'finalizado'
GROUP BY 1
ORDER BY 1;

-- Verificación de servicios cuyo mes cambia al convertir de Bolivia a UTC.
SELECT sol.titulo,
       s.finalizado_en AT TIME ZONE 'America/La_Paz' AS hora_bolivia,
       s.finalizado_en AT TIME ZONE 'UTC' AS hora_utc
FROM servicios s
JOIN solicitudes_servicio sol ON sol.id = s.solicitud_id
JOIN usuarios u ON u.id = s.trabajador_id AND u.telefono = '69001122'
WHERE s.estado = 'finalizado'
  AND to_char(s.finalizado_en AT TIME ZONE 'America/La_Paz', 'YYYY-MM')
   <> to_char(s.finalizado_en AT TIME ZONE 'UTC', 'YYYY-MM');

-- Para demostrar el 120% en diciembre (6 de 6), cambia la meta de 8 a 5:
-- UPDATE metas_mensuales_trabajador
--    SET meta_servicios = 5, actualizado_en = NOW()
--  WHERE trabajador_id = (SELECT id FROM usuarios WHERE telefono = '69001122')
--    AND anio = 2026 AND mes = 12;
