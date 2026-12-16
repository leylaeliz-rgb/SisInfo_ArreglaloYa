import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { MetasTrabajadorRepository, ProgresoMetaDatos } from '../core/metas.repository';

@Injectable()
export class MetasTrabajadorTypeOrmRepository implements MetasTrabajadorRepository {
  constructor(private readonly db: DataSource) {}

  async guardar(usuarioId: string, anio: number, mes: number, meta: number): Promise<boolean> {
    const filas = await this.db.query(
      `INSERT INTO metas_mensuales_trabajador (trabajador_id, anio, mes, meta_servicios)
       SELECT usuario_id, $2::smallint, $3::smallint, $4::smallint
       FROM perfiles_trabajador WHERE usuario_id = $1
       ON CONFLICT (trabajador_id, anio, mes)
       DO UPDATE SET meta_servicios = EXCLUDED.meta_servicios, actualizado_en = NOW() // editar cuando quiera
       RETURNING meta_servicios`,
      [usuarioId, anio, mes, meta],
    );
    return filas.length > 0;
  }

  async progreso(usuarioId: string, anio: number, mes: number): Promise<ProgresoMetaDatos> {
    const [fila] = await this.db.query(
      `WITH rango AS (
         SELECT make_date($2::int, $3::int, 1)::timestamp                      AS inicio,
                (make_date($2::int, $3::int, 1) + INTERVAL '1 month')::timestamp AS fin
       )
       SELECT
         (SELECT meta_servicios FROM metas_mensuales_trabajador
           WHERE trabajador_id = $1 AND anio = $2::int AND mes = $3::int) AS "metaServicios",
         (SELECT count(*)::int FROM servicios s, rango r
           WHERE s.trabajador_id = $1 AND s.estado = 'finalizado'
             AND s.finalizado_en >= r.inicio AT TIME ZONE 'America/La_Paz'
             AND s.finalizado_en <  r.fin    AT TIME ZONE 'America/La_Paz') AS "serviciosCompletados"`,
      [usuarioId, anio, mes],
    );
    return fila;
  }
}