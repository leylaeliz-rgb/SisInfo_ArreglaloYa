import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import {
  AccionPago, OperacionesPagoRepository, PagoNoPermitido, PagoRegistrado, ServicioInaccesible,
} from '../core/operaciones-pago';
import { aCentavos, deCentavos, pendienteEnCentavos, validarNuevoPago } from '../core/seguimiento-pagos';
import {
  AnticipoQrRepository,
  DatosAnticipoQr,
  DatosQrGenerado,
  AnticipoQrRegistrado,
  ComprobanteAnticipoPendiente,
  ResultadoRevisionComprobanteAnticipo,
} from '../core/anticipo-qr.repository';

const columnas = 'id, servicio_id, tipo, monto, moneda, metodo, estado';

@Injectable()
export class OperacionesPagoTypeOrmRepository
  implements OperacionesPagoRepository, AnticipoQrRepository {
  constructor(private readonly db: DataSource) {}

  ejecutar(servicioId: string, usuarioId: string, accion: AccionPago): Promise<PagoRegistrado> {
    return this.db.transaction(async (tx) => {
      const [servicio] = await tx.query(
        'SELECT cliente_id, trabajador_id, estado, iniciado_en, cancelado_por, fecha_visita, cancelado_en FROM servicios WHERE id = $1 FOR UPDATE',
        [servicioId],
      );
      if (accion.tipo === 'revertir-anticipo') {
        if (!servicio) throw new ServicioInaccesible('No se encontró el servicio.');
        if (servicio.estado !== 'cancelado' || servicio.iniciado_en) {
          throw new PagoNoPermitido('La reversión requiere un servicio cancelado antes de iniciar.');
        }
     if (servicio.cancelado_por === servicio.cliente_id &&
                    servicio.fecha_visita && servicio.cancelado_en &&
            servicio.fecha_visita.getTime() - servicio.cancelado_en.getTime() < 7_200_000) {
          throw new PagoNoPermitido('La cancelación del cliente no cumple la ventana de devolución.');
        }
        
        const [pago]: PagoRegistrado[] = await tx.query(
          `SELECT ${columnas} FROM pagos WHERE servicio_id=$1 AND tipo='anticipo'
           AND metodo='qr_simulado' AND estado='confirmado'`,
          [servicioId],
        );
        if (!pago) throw new PagoNoPermitido('No hay un anticipo simulado confirmado.');
        await tx.query(
          `INSERT INTO reversiones_pago_simulado (pago_id, registrada_por, motivo)
           VALUES ($1,$2,$3) ON CONFLICT (pago_id) DO NOTHING`,
          [pago.id, usuarioId, accion.motivo],
        );
        return { ...pago, estado: 'revertido' };
      }

      const participante = accion.tipo === 'confirmar-saldo' ? servicio?.trabajador_id : servicio?.cliente_id;
      if (participante !== usuarioId) {
        throw new ServicioInaccesible('No se encontró el servicio para esta operación.');
      }

      const tipo = accion.tipo === 'anticipo' ? 'anticipo' : 'saldo';
      const [pago]: PagoRegistrado[] = await tx.query(
        `SELECT ${columnas} FROM pagos WHERE servicio_id = $1 AND tipo = $2 FOR UPDATE`,
        [servicioId, tipo],
      );
      if (servicio.estado === 'cancelado') {
        throw new PagoNoPermitido('El servicio está cancelado.');
      }

      if (accion.tipo === 'confirmar-saldo') {
        if (servicio.estado !== 'finalizado' || !pago || !['reportado', 'confirmado'].includes(pago.estado)) {
          throw new PagoNoPermitido('El cliente debe reportar el saldo después de finalizar el servicio.');
        }
        const [reporte] = await tx.query(
          "SELECT 1 FROM confirmaciones_pago WHERE pago_id = $1 AND tipo_confirmacion = 'cliente_pago' AND usuario_id = $2",
          [pago.id, servicio.cliente_id],
        );
        if (!reporte) {
          throw new PagoNoPermitido('Falta la confirmación del cliente.');
        }
        await this.confirmar(tx, pago.id, usuarioId, 'trabajador_recepcion');
        await tx.query(
          "UPDATE pagos SET estado = 'confirmado', confirmado_en = COALESCE(confirmado_en, NOW()) WHERE id = $1",
          [pago.id],
        );
        return { ...pago, estado: 'confirmado' };
      }

      const metodo = accion.tipo === 'anticipo' ? 'qr_simulado' : accion.metodo;
      if (pago) {
        if (pago.metodo !== metodo || !['reportado', 'confirmado'].includes(pago.estado)) {
          throw new PagoNoPermitido('Ya existe un registro de pago con otras condiciones.');
        }
        return pago;
      }

      if (tipo === 'anticipo' && !['precio_fijado', 'agendado'].includes(servicio.estado)) {
        throw new PagoNoPermitido('El anticipo requiere un precio fijado y un servicio sin iniciar.');
      }
      if (tipo === 'saldo' && servicio.estado !== 'finalizado') {
        throw new PagoNoPermitido('El saldo se reporta después de finalizar el servicio.');
      }

      const [resumen] = await tx.query(
        `SELECT moneda, total_acordado, ROUND(total_acordado * 0.25, 2) AS anticipo
         FROM resumen_financiero_servicio WHERE servicio_id = $1`,
        [servicioId],
      );
      if (!resumen) {
        throw new PagoNoPermitido('Falta el resumen financiero del servicio.');
      }
      const [anticipo] = tipo === 'saldo' ? await tx.query(
        `SELECT monto
        FROM pagos
        WHERE servicio_id = $1
          AND tipo = 'anticipo'
          AND estado = 'confirmado'
          AND metodo IN ('qr_simulado', 'qr_pasarela')`,
        [servicioId],
      ) : [];
      if (tipo === 'saldo' && !anticipo) {
        throw new PagoNoPermitido('Falta un anticipo confirmado para este servicio.');
      }
      if (anticipo && Number(anticipo.monto) > Number(resumen.total_acordado)) {
        throw new PagoNoPermitido('El anticipo supera el total acordado.');
      }

      const existentes = await tx.query(
        `SELECT p.tipo, p.monto, CASE WHEN r.pago_id IS NULL THEN p.estado ELSE 'revertido' END AS estado
         FROM pagos p LEFT JOIN reversiones_pago_simulado r ON r.pago_id = p.id
         WHERE p.servicio_id = $1`,
        [servicioId],
      );
      // Anticipo: 25 % del total. Saldo: lo que todavía se adeuda.
      const monto = tipo === 'anticipo'
        ? deCentavos(aCentavos(resumen.anticipo))
        : deCentavos(pendienteEnCentavos(resumen.total_acordado, existentes));
      // Un pago nunca puede superar el importe adeudado.
      validarNuevoPago(resumen.total_acordado, existentes, monto);

      const [nuevo]: PagoRegistrado[] = await tx.query(
        `INSERT INTO pagos (servicio_id, tipo, monto, moneda, metodo, destino, estado, registrado_por, confirmado_en)
         VALUES ($1, $2, $3::numeric, $4, $5, $6, $7, $8,
                 CASE WHEN $2::varchar = 'anticipo' THEN NOW() END)
         RETURNING ${columnas}`,
        [servicioId, tipo, monto, resumen.moneda, metodo,
          tipo === 'anticipo' ? 'plataforma' : 'trabajador',
          tipo === 'anticipo' ? 'confirmado' : 'reportado', usuarioId],
      );
      await this.confirmar(tx, nuevo.id, usuarioId, 'cliente_pago');
      return nuevo;
    });
  }

  async obtenerDatosParaQr(
    servicioId: string,
    usuarioId: string,
  ): Promise<DatosAnticipoQr> {
    const [fila] = await this.db.query(
      `SELECT s.cliente_id, s.estado, r.moneda,
              ROUND(r.total_acordado * 0.25, 2)::text AS monto
       FROM servicios s
       JOIN resumen_financiero_servicio r ON r.servicio_id = s.id
       WHERE s.id = $1`,
      [servicioId],
    );

    if (!fila || String(fila.cliente_id) !== usuarioId) {
      throw new ServicioInaccesible('No se encontró el servicio para esta operación.');
    }

    if (!['precio_fijado', 'agendado'].includes(fila.estado)) {
      throw new PagoNoPermitido(
        'El anticipo requiere un precio fijado y un servicio sin iniciar.',
      );
    }

    const [existente] = await this.db.query(
      `SELECT id, estado FROM pagos
       WHERE servicio_id = $1 AND tipo = 'anticipo'`,
      [servicioId],
    );

    if (existente && existente.estado !== 'vencido') {
      throw new PagoNoPermitido(
        'Ya existe un anticipo pendiente o confirmado para este servicio.',
      );
    }

    return {
      servicioId,
      usuarioId,
      monto: fila.monto,
      moneda: fila.moneda,
    };
  }

  async registrarQrPendiente(
    servicioId: string,
    usuarioId: string,
    datos: DatosQrGenerado,
    monto: string,
    moneda: string,
  ): Promise<AnticipoQrRegistrado> {
    return this.db.transaction(async (tx) => {
      const [servicio] = await tx.query(
        `SELECT s.cliente_id, s.estado, r.moneda,
                ROUND(r.total_acordado * 0.25, 2)::text AS monto
         FROM servicios s
         JOIN resumen_financiero_servicio r ON r.servicio_id = s.id
         WHERE s.id = $1
         FOR UPDATE OF s`,
        [servicioId],
      );

      if (!servicio || String(servicio.cliente_id) !== usuarioId) {
        throw new ServicioInaccesible('No se encontró el servicio para esta operación.');
      }

      if (!['precio_fijado', 'agendado'].includes(servicio.estado)) {
        throw new PagoNoPermitido('El servicio no permite registrar un anticipo.');
      }

      if (
        servicio.moneda !== moneda ||
        aCentavos(servicio.monto) !== aCentavos(monto)
      ) {
        throw new PagoNoPermitido(
          'El monto o la moneda del QR no coinciden con el servicio.',
        );
      }

      const [existente] = await tx.query(
        `SELECT id, estado FROM pagos
         WHERE servicio_id = $1 AND tipo = 'anticipo'
         FOR UPDATE`,
        [servicioId],
      );

      if (existente && existente.estado !== 'vencido') {
        throw new PagoNoPermitido(
          'Ya existe un anticipo pendiente o confirmado para este servicio.',
        );
      }

      if (existente) {
        const [[renovado]] = await tx.query(
          `UPDATE pagos
           SET estado = 'pendiente', referencia_pasarela = $2, qr_vence_en = $3,
               confirmado_en = NULL
           WHERE id = $1
           RETURNING id, servicio_id, monto::text AS monto, moneda,
                     referencia_pasarela, qr_vence_en, estado`,
          [existente.id, datos.referencia, datos.fechaVencimiento],
        );
        return {
          ...renovado,
          id: String(renovado.id),
          servicio_id: String(renovado.servicio_id),
        };
      }

      const [pago] = await tx.query(
        `INSERT INTO pagos (
           servicio_id, tipo, monto, moneda, metodo, destino,
           estado, registrado_por, referencia_pasarela, qr_vence_en
         )
         VALUES ($1, 'anticipo', $2::numeric, $3, 'qr_pasarela',
                 'plataforma', 'pendiente', $4, $5, $6)
         RETURNING id, servicio_id, monto::text AS monto, moneda,
                   referencia_pasarela, qr_vence_en, estado`,
        [
          servicioId,
          monto,
          moneda,
          usuarioId,
          datos.referencia,
          datos.fechaVencimiento,
        ],
      );

      return {
        ...pago,
        id: String(pago.id),
        servicio_id: String(pago.servicio_id),
      };
    });
  }

async actualizarEstadoQr(
  servicioId: string,
  usuarioId: string,
  referencia: string,
  estado: 'confirmado' | 'vencido',
): Promise<AnticipoQrRegistrado | null> {
  return this.db.transaction(async (tx) => {
    const [pago] = await tx.query(
      `SELECT p.id, p.servicio_id, p.monto::text AS monto,
              p.moneda, p.referencia_pasarela, p.qr_vence_en, p.estado
       FROM pagos p
       JOIN servicios s ON s.id = p.servicio_id
       WHERE p.servicio_id = $1
         AND s.cliente_id = $2
         AND p.tipo = 'anticipo'
         AND p.metodo = 'qr_pasarela'
         AND p.referencia_pasarela = $3
       FOR UPDATE OF p`,
      [servicioId, usuarioId, referencia],
    );

    if (!pago) {
      return null;
    }

    // Solo actualizamos pagos que todavía están pendientes.
    if (pago.estado === 'pendiente') {
      await tx.query(
        `UPDATE pagos
         SET estado = $2::varchar,
             confirmado_en = CASE
               WHEN $2::varchar = 'confirmado' THEN COALESCE(confirmado_en, NOW())
               ELSE confirmado_en
             END
         WHERE id = $1
           AND estado = 'pendiente'`,
        [pago.id, estado],
      );
    }

    const [actualizado] = await tx.query(
      `SELECT id, servicio_id, monto::text AS monto, moneda,
              referencia_pasarela, qr_vence_en, estado
       FROM pagos
       WHERE id = $1`,
      [pago.id],
    );

    return {
      ...actualizado,
      id: String(actualizado.id),
      servicio_id: String(actualizado.servicio_id),
    };
  });
}

  async obtenerQr(
    servicioId: string,
    usuarioId: string,
  ): Promise<AnticipoQrRegistrado | null> {
    const [pago] = await this.db.query(
      `SELECT p.id, p.servicio_id, p.monto::text AS monto, p.moneda,
              p.referencia_pasarela, p.qr_vence_en, p.estado
       FROM pagos p
       JOIN servicios s ON s.id = p.servicio_id
       WHERE p.servicio_id = $1
         AND p.tipo = 'anticipo'
         AND p.metodo = 'qr_pasarela'
         AND s.cliente_id = $2`,
      [servicioId, usuarioId],
    );

    if (!pago) return null;

    return {
      ...pago,
      id: String(pago.id),
      servicio_id: String(pago.servicio_id),
    };
  }

  listarComprobantesPendientes(): Promise<ComprobanteAnticipoPendiente[]> {
    return this.db.query(
      `SELECT p.id::text AS pago_id, c.id::text AS comprobante_id,
              s.id::text AS servicio_id, u.nombre_completo AS cliente,
              ss.titulo, p.monto::text AS monto, p.moneda,
              c.nombre_archivo, c.subido_en
       FROM comprobantes_pago c
       JOIN pagos p ON p.id = c.pago_id
       JOIN servicios s ON s.id = p.servicio_id
       JOIN solicitudes_servicio ss ON ss.id = s.solicitud_id
       JOIN usuarios u ON u.id = s.cliente_id
       WHERE p.tipo = 'anticipo' AND p.estado IN ('pendiente', 'vencido')
         AND c.estado_revision = 'pendiente'
       ORDER BY c.subido_en ASC
       LIMIT 200`,
    );
  }

  async revisarComprobante(
    pagoId: string,
    comprobanteId: string,
    administradorId: string,
    recibido: boolean,
  ): Promise<ResultadoRevisionComprobanteAnticipo | null> {
    return this.db.transaction(async tx => {
      const [comprobante] = await tx.query(
        `SELECT c.id, p.id AS pago_id, p.servicio_id, p.monto::text AS monto,
                p.moneda, p.referencia_pasarela, p.qr_vence_en, p.estado
         FROM comprobantes_pago c
         JOIN pagos p ON p.id = c.pago_id
         WHERE p.id = $1 AND c.id = $2 AND p.tipo = 'anticipo'
           AND p.metodo = 'qr_pasarela' AND p.estado IN ('pendiente', 'vencido')
           AND c.estado_revision = 'pendiente'
         FOR UPDATE OF p, c`,
        [pagoId, comprobanteId],
      );
      if (!comprobante) return null;

      if (!recibido) {
        await tx.query(
          `UPDATE comprobantes_pago
           SET estado_revision = 'rechazado', revisado_por = $2, revisado_en = NOW()
           WHERE id = $1`,
          [comprobanteId, administradorId],
        );
        return {
          pago_id: String(comprobante.pago_id),
          estado_pago: comprobante.estado,
          estado_comprobante: 'rechazado',
        };
      }

      const [actualizado] = await tx.query(
        `UPDATE pagos SET estado = 'confirmado', confirmado_en = NOW()
         WHERE id = $1 AND estado IN ('pendiente', 'vencido')
         RETURNING id, servicio_id, monto::text AS monto, moneda,
                   referencia_pasarela, qr_vence_en, estado`,
        [pagoId],
      );
      if (!actualizado) return null;
      await tx.query(
        `UPDATE comprobantes_pago
         SET estado_revision = 'aprobado', revisado_por = $2, revisado_en = NOW()
         WHERE id = $1`,
        [comprobanteId, administradorId],
      );
      await tx.query(
        `INSERT INTO confirmaciones_pago (pago_id, usuario_id, tipo_confirmacion)
         VALUES ($1, $2, 'administrador_pago')
         ON CONFLICT (pago_id, tipo_confirmacion) DO NOTHING`,
        [pagoId, administradorId],
      );
      return {
        pago_id: String(actualizado.id),
        estado_pago: actualizado.estado,
        estado_comprobante: 'aprobado',
      };
    });
  }

  private async confirmar(tx: EntityManager, pagoId: string, usuarioId: string, tipo: string) {
    await tx.query(
      `INSERT INTO confirmaciones_pago (pago_id, usuario_id, tipo_confirmacion)
       VALUES ($1, $2, $3) ON CONFLICT (pago_id, tipo_confirmacion) DO NOTHING`,
      [pagoId, usuarioId, tipo],
    );
  }
}
