import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { FiltroLiquidaciones, Liquidacion, LiquidacionesRepository } from '../core/liquidaciones';

const columnas = `id, servicio_id, trabajador_id, moneda, precio_final, anticipo_cobrado,
  porcentaje_comision, monto_comision, monto_transferir, estado,
  referencia_transferencia, pagada_por, pagada_en, creada_en`;

@Injectable()
export class LiquidacionesTypeOrmRepository implements LiquidacionesRepository {
  constructor(private readonly db: DataSource) {}

  async generarPendiente(servicioId: string): Promise<Liquidacion | undefined> {
    // Todo el cálculo se hace en SQL con NUMERIC (exacto, sin decimales flotantes):
    //   comisión   = 5 % del precio final, redondeada a 2 decimales
    //   a transferir = anticipo efectivamente cobrado - comisión (nunca negativo)
    // Solo se genera si el servicio está finalizado y el saldo ya fue confirmado.
    // UNIQUE (servicio_id) + ON CONFLICT DO NOTHING garantizan una sola liquidación.
    const [creada] = await this.db.query(
      `INSERT INTO liquidaciones (servicio_id, trabajador_id, moneda, precio_final, anticipo_cobrado,
                                  porcentaje_comision, monto_comision, monto_transferir)
       SELECT s.id, s.trabajador_id, r.moneda, r.total_acordado, a.cobrado, 5.00,
              ROUND(r.total_acordado * 5.00 / 100, 2),
              GREATEST(a.cobrado - ROUND(r.total_acordado * 5.00 / 100, 2), 0)
       FROM servicios s
       JOIN resumen_financiero_servicio r ON r.servicio_id = s.id
       CROSS JOIN LATERAL (
         SELECT COALESCE(SUM(p.monto), 0) AS cobrado
         FROM pagos p
         WHERE p.servicio_id = s.id AND p.tipo = 'anticipo' AND p.estado = 'confirmado'
           AND NOT EXISTS (SELECT 1 FROM reversiones_pago_simulado v WHERE v.pago_id = p.id)
       ) a
       WHERE s.id = $1 AND s.estado = 'finalizado'
         AND EXISTS (SELECT 1 FROM pagos p WHERE p.servicio_id = s.id AND p.tipo = 'saldo' AND p.estado = 'confirmado')
       ON CONFLICT (servicio_id) DO NOTHING
       RETURNING ${columnas}`,
      [servicioId],
    );
    if (creada) return creada;

    // Ya existía (o todavía no corresponde): se devuelve la que haya, si la hay.
    const [existente] = await this.db.query(
      `SELECT ${columnas} FROM liquidaciones WHERE servicio_id = $1`, [servicioId],
    );
    return existente;
  }

  listar(filtro: FiltroLiquidaciones): Promise<Liquidacion[]> {
    return this.db.query(
      `SELECT ${columnas} FROM liquidaciones
       WHERE ($1::bigint IS NULL OR trabajador_id = $1::bigint)
         AND ($2::text IS NULL OR estado = $2::text)
       ORDER BY creada_en DESC, id DESC LIMIT 200`,
      [filtro.trabajadorId ?? null, filtro.estado ?? null],
    );
  }

  async obtener(id: string, trabajadorId?: string): Promise<Liquidacion | undefined> {
    const [fila] = await this.db.query(
      `SELECT ${columnas} FROM liquidaciones
       WHERE id = $1 AND ($2::bigint IS NULL OR trabajador_id = $2::bigint)`,
      [id, trabajadorId ?? null],
    );
    return fila;
  }

  registrarTransferencia(id: string, referencia: string, administradorId: string): Promise<Liquidacion | undefined> {
    return this.db.transaction(async (tx) => {
      // Solo una liquidación pendiente puede pasar a pagada. Si dos peticiones llegan a la vez,
      // la segunda espera el bloqueo de fila, ya no la encuentra pendiente y devuelve la original.
      // OJO: en TypeORM un UPDATE ... RETURNING devuelve [filas, cantidad], no solo las filas.
      const [filasActualizadas] = await tx.query(
        `UPDATE liquidaciones
         SET estado = 'pagada', referencia_transferencia = $2, pagada_por = $3, pagada_en = NOW()
         WHERE id = $1 AND estado = 'pendiente'
         RETURNING ${columnas}`,
        [id, referencia, administradorId],
      );
      if (filasActualizadas.length > 0) return filasActualizadas[0];

      const [existente] = await tx.query(`SELECT ${columnas} FROM liquidaciones WHERE id = $1`, [id]);
      return existente;
    });
  }
}
