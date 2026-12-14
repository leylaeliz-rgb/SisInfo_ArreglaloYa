BEGIN;

ALTER TABLE comprobantes_pago
    ADD COLUMN IF NOT EXISTS estado_revision VARCHAR(15) NOT NULL DEFAULT 'pendiente',
    ADD COLUMN IF NOT EXISTS revisado_por BIGINT REFERENCES usuarios(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS revisado_en TIMESTAMPTZ;

ALTER TABLE comprobantes_pago
    DROP CONSTRAINT IF EXISTS comprobantes_pago_estado_revision_check,
    DROP CONSTRAINT IF EXISTS comprobantes_pago_check,
    DROP CONSTRAINT IF EXISTS comprobantes_pago_revision_check,
    ADD CONSTRAINT comprobantes_pago_estado_revision_check
        CHECK (estado_revision IN ('pendiente', 'aprobado', 'rechazado')),
    ADD CONSTRAINT comprobantes_pago_revision_check
        CHECK ((estado_revision = 'pendiente' AND revisado_por IS NULL AND revisado_en IS NULL)
            OR (estado_revision IN ('aprobado', 'rechazado')
                AND revisado_por IS NOT NULL AND revisado_en IS NOT NULL));

ALTER TABLE confirmaciones_pago
    DROP CONSTRAINT IF EXISTS confirmaciones_pago_tipo_confirmacion_check,
    ADD CONSTRAINT confirmaciones_pago_tipo_confirmacion_check
        CHECK (tipo_confirmacion IN ('cliente_pago', 'trabajador_recepcion', 'administrador_pago'));

COMMIT;
