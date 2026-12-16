import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CategoriaPreferida, SolicitudesRepository } from '../core/consulta.repository';

@Injectable()
export class SolicitudesTypeOrmRepository implements SolicitudesRepository {
  constructor(private readonly db: DataSource) {}

  listar(usuarioId: string): Promise<Record<string, unknown>[]> {
    return this.db.query(
      `SELECT id, titulo, descripcion, modalidad, estado, categoria_id, zona_id, urgente, creada_en FROM solicitudes_servicio WHERE cliente_id = $1 ORDER BY id DESC LIMIT 100`,
      [usuarioId],
    );
  }

  obtenerCategoriasPreferidas(usuarioId: string): Promise<CategoriaPreferida[]> {
    return this.db.query(
      `SELECT
         c.id::text AS categoria_id,
         c.codigo,
         c.nombre,
         COUNT(s.id)::int AS cantidad_solicitudes
       FROM solicitudes_servicio s
       INNER JOIN categorias c ON c.id = s.categoria_id
       WHERE s.cliente_id = $1
       GROUP BY c.id, c.codigo, c.nombre
       ORDER BY cantidad_solicitudes DESC, c.nombre ASC
       LIMIT 3`,
      [usuarioId],
    );
  }
}