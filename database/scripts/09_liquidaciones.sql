-- Liquidación manual al trabajador.
-- La plataforma cobra el anticipo; al finalizar el servicio y confirmarse el saldo
-- se calcula cuánto debe transferir al trabajador: anticipo cobrado - comisión del 5 %
-- sobre el precio final. Administración registra después la referencia de la transferencia.
BEGIN;

CREATE TABLE IF NOT EXISTS liquidaciones (
    id                       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    servicio_id              BIGINT NOT NULL UNIQUE REFERENCES servicios(id) ON DELETE RESTRICT,
    trabajador_id            BIGINT NOT NULL REFERENCES perfiles_trabajador(usuario_id) ON DELETE RESTRICT,
    moneda                   CHAR(3) NOT NULL DEFAULT 'BOB',
    precio_final             NUMERIC(12,2) NOT NULL CHECK (precio_final >= 0),
    anticipo_cobrado         NUMERIC(12,2) NOT NULL CHECK (anticipo_cobrado >= 0),
    porcentaje_comision      NUMERIC(5,2)  NOT NULL DEFAULT 5.00 CHECK (porcentaje_comision = 5.00),
    monto_comision           NUMERIC(12,2) NOT NULL CHECK (monto_comision >= 0),
    monto_transferir         NUMERIC(12,2) NOT NULL CHECK (monto_transferir >= 0),
    estado                   VARCHAR(10) NOT NULL DEFAULT 'pendiente'
                             CHECK (estado IN ('pendiente', 'pagada')),
    referencia_transferencia VARCHAR(100),
    pagada_por               BIGINT REFERENCES usuarios(id) ON DELETE RESTRICT,
    pagada_en                TIMESTAMPTZ,
    creada_en                TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- El importe siempre sigue la fórmula acordada, aunque alguien escriba SQL a mano.
    CHECK (monto_comision = ROUND(precio_final * porcentaje_comision / 100, 2)),
    CHECK (monto_transferir = GREATEST(anticipo_cobrado - monto_comision, 0)),
    -- Pagada exige referencia, responsable y fecha; pendiente no puede tenerlas.
    CHECK (
        (estado = 'pagada' AND referencia_transferencia IS NOT NULL AND pagada_por IS NOT NULL AND pagada_en IS NOT NULL)
        OR (estado = 'pendiente' AND referencia_transferencia IS NULL AND pagada_por IS NULL AND pagada_en IS NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_liquidaciones_trabajador ON liquidaciones(trabajador_id, creada_en DESC);
CREATE INDEX IF NOT EXISTS idx_liquidaciones_estado ON liquidaciones(estado, creada_en);

COMMIT;
