-- Ejecutar después de 09_anticipo_qr_y_liquidaciones.sql y 09_liquidaciones.sql.
-- Ante diferencias, se cancela la transacción. Revisar el servicio indicado
-- antes de reintentar. No usar CASCADE para retirar la tabla anterior.
BEGIN;
SET LOCAL search_path = pg_catalog, public;
SET LOCAL lock_timeout = '10s';

DO $$
BEGIN
    IF to_regclass('public.liquidaciones') IS NULL THEN
        RAISE EXCEPTION 'Falta ejecutar 09_liquidaciones.sql';
    END IF;
END $$;

LOCK TABLE public.servicios, public.resumen_financiero_servicio,
           public.liquidaciones IN SHARE ROW EXCLUSIVE MODE;

-- El índice único de servicios(id, trabajador_id) procede del primer script 09.
ALTER TABLE public.liquidaciones
    DROP CONSTRAINT IF EXISTS fk_liquidaciones_servicio_trabajador,
    ADD CONSTRAINT fk_liquidaciones_servicio_trabajador
        FOREIGN KEY (servicio_id, trabajador_id)
        REFERENCES public.servicios (id, trabajador_id) ON DELETE RESTRICT;

DO $$
DECLARE
    conflicto bigint;
    anteriores bigint;
    copiadas bigint;
BEGIN
    IF to_regclass('public.liquidaciones_trabajador') IS NULL THEN
        RETURN;
    END IF;
    LOCK TABLE public.liquidaciones_trabajador IN ACCESS EXCLUSIVE MODE;
    SELECT count(*) INTO anteriores FROM public.liquidaciones_trabajador;

    -- La tabla original no guarda el precio final. Solo se reconstruye si
    -- el resumen del servicio respalda la moneda y la comisión histórica.
    SELECT a.servicio_id INTO conflicto
    FROM public.liquidaciones_trabajador a
    LEFT JOIN public.resumen_financiero_servicio r ON r.servicio_id = a.servicio_id
    WHERE r.servicio_id IS NULL OR r.moneda <> a.moneda
       OR r.porcentaje_comision <> 5
       OR round(r.total_acordado * r.porcentaje_comision / 100, 2) <> a.monto_comision
       OR length(a.referencia_transferencia) > 100
    LIMIT 1;
    IF FOUND THEN
        RAISE EXCEPTION 'Revisar resumen financiero o referencia del servicio %', conflicto;
    END IF;

    INSERT INTO public.liquidaciones (
        servicio_id, trabajador_id, moneda, precio_final, anticipo_cobrado,
        porcentaje_comision, monto_comision, monto_transferir, estado,
        referencia_transferencia, pagada_por, pagada_en, creada_en
    )
    SELECT a.servicio_id, a.trabajador_id, a.moneda, r.total_acordado, a.monto_anticipo,
           r.porcentaje_comision, a.monto_comision, a.monto_transferencia, a.estado,
           a.referencia_transferencia, a.registrada_por, a.pagada_en, a.creada_en
    FROM public.liquidaciones_trabajador a
    JOIN public.resumen_financiero_servicio r ON r.servicio_id = a.servicio_id
    ON CONFLICT (servicio_id) DO NOTHING;
    GET DIAGNOSTICS copiadas = ROW_COUNT;

    -- Comparar también los servicios que ya existían en ambas tablas.
    -- IS DISTINCT FROM detecta diferencias incluso en campos que admiten NULL.
    SELECT a.servicio_id INTO conflicto
    FROM public.liquidaciones_trabajador a
    LEFT JOIN public.liquidaciones l ON l.servicio_id = a.servicio_id
    LEFT JOIN public.resumen_financiero_servicio r ON r.servicio_id = a.servicio_id
    WHERE (a.trabajador_id, a.moneda, a.monto_anticipo, a.monto_comision,
           a.monto_transferencia, a.estado, a.referencia_transferencia,
           a.registrada_por, a.pagada_en, a.creada_en, r.total_acordado, r.porcentaje_comision)
      IS DISTINCT FROM
          (l.trabajador_id, l.moneda, l.anticipo_cobrado, l.monto_comision,
           l.monto_transferir, l.estado, l.referencia_transferencia,
           l.pagada_por, l.pagada_en, l.creada_en, l.precio_final, l.porcentaje_comision)
    LIMIT 1;
    IF FOUND THEN
        RAISE EXCEPTION 'Liquidaciones distintas para el servicio %. Se cancela la consolidación.', conflicto;
    END IF;

    DROP TABLE public.liquidaciones_trabajador RESTRICT;
    RAISE NOTICE 'Liquidaciones verificadas: %. Copiadas: %. Coincidentes: %.',
        anteriores, copiadas, anteriores - copiadas;
END $$;

COMMIT;
