BEGIN;

-- Los pagos históricos conservan su método y sus datos de pasarela en NULL.
ALTER TABLE pagos
    ADD COLUMN IF NOT EXISTS referencia_pasarela TEXT,
    ADD COLUMN IF NOT EXISTS qr_vence_en TIMESTAMPTZ;

ALTER TABLE pagos
    DROP CONSTRAINT IF EXISTS pagos_metodo_check,
    DROP CONSTRAINT IF EXISTS pagos_estado_check,
    DROP CONSTRAINT IF EXISTS pagos_check,
    DROP CONSTRAINT IF EXISTS pagos_tipo_destino_metodo_check,
    DROP CONSTRAINT IF EXISTS pagos_datos_qr_check,
    ADD CONSTRAINT pagos_metodo_check
        CHECK (metodo IN ('qr_simulado', 'qr_pasarela', 'efectivo', 'qr_acordado', 'otro')),
    ADD CONSTRAINT pagos_estado_check
        CHECK (estado IN ('pendiente', 'reportado', 'confirmado', 'observado')
            OR (metodo = 'qr_pasarela' AND estado = 'vencido')),
    ADD CONSTRAINT pagos_tipo_destino_metodo_check
        CHECK ((tipo = 'anticipo' AND destino = 'plataforma'
                AND metodo IN ('qr_simulado', 'qr_pasarela'))
            OR (tipo = 'saldo' AND destino = 'trabajador'
                AND metodo IN ('efectivo', 'qr_acordado', 'otro'))),
    ADD CONSTRAINT pagos_datos_qr_check
        CHECK ((metodo = 'qr_pasarela'
                AND referencia_pasarela IS NOT NULL
                AND btrim(referencia_pasarela) <> ''
                AND qr_vence_en IS NOT NULL
                AND estado IN ('pendiente', 'confirmado', 'vencido')
                AND (estado = 'confirmado') = (confirmado_en IS NOT NULL))
            OR (metodo <> 'qr_pasarela'
                AND referencia_pasarela IS NULL AND qr_vence_en IS NULL));

CREATE UNIQUE INDEX IF NOT EXISTS idx_pagos_referencia_pasarela
    ON pagos (referencia_pasarela) WHERE referencia_pasarela IS NOT NULL;

-- La clave compuesta permite comprobar que la liquidación corresponde
-- al trabajador asignado al servicio.
CREATE UNIQUE INDEX IF NOT EXISTS idx_servicios_id_trabajador
    ON servicios (id, trabajador_id);

CREATE TABLE IF NOT EXISTS liquidaciones_trabajador (
    servicio_id              BIGINT PRIMARY KEY,
    trabajador_id            BIGINT NOT NULL,
    moneda                   CHAR(3) NOT NULL DEFAULT 'BOB',
    monto_anticipo           NUMERIC(12,2) NOT NULL CHECK (monto_anticipo >= 0),
    monto_comision           NUMERIC(12,2) NOT NULL CHECK (monto_comision >= 0),
    monto_transferencia      NUMERIC(12,2) NOT NULL CHECK (monto_transferencia >= 0),
    estado                   VARCHAR(15) NOT NULL DEFAULT 'pendiente'
                             CHECK (estado IN ('pendiente', 'pagada')),
    referencia_transferencia TEXT,
    creada_en                TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    pagada_en                TIMESTAMPTZ,
    registrada_por           BIGINT REFERENCES usuarios(id) ON DELETE RESTRICT,
    FOREIGN KEY (servicio_id, trabajador_id)
        REFERENCES servicios(id, trabajador_id) ON DELETE RESTRICT,
    CHECK (monto_transferencia = monto_anticipo - monto_comision),
    CHECK ((estado = 'pendiente' AND referencia_transferencia IS NULL
            AND pagada_en IS NULL AND registrada_por IS NULL)
        OR (estado = 'pagada' AND referencia_transferencia IS NOT NULL
            AND btrim(referencia_transferencia) <> ''
            AND pagada_en IS NOT NULL AND registrada_por IS NOT NULL))
);

COMMIT;
