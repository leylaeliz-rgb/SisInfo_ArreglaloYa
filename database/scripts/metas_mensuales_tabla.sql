CREATE TABLE metas_mensuales_trabajador (
  trabajador_id  BIGINT NOT NULL REFERENCES perfiles_trabajador(usuario_id),
  anio           SMALLINT NOT NULL,
  mes            SMALLINT NOT NULL CHECK (mes BETWEEN 1 AND 12),
  meta_servicios SMALLINT NOT NULL CHECK (meta_servicios BETWEEN 1 AND 90),
  creado_en      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (trabajador_id, anio, mes)
);