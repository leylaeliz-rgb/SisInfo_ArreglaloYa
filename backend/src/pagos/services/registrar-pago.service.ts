import { AccionPago, OperacionesPagoRepository } from '../core/operaciones-pago';
import { LiquidacionesService } from './liquidaciones.service';

export class RegistrarPagoService {
  constructor(
    private readonly pagos: OperacionesPagoRepository,
    private readonly liquidaciones: LiquidacionesService,
  ) {}

  async ejecutar(servicioId: string, usuarioId: string, accion: AccionPago) {
    const pago = await this.pagos.ejecutar(servicioId, usuarioId, accion);

    // Con el saldo confirmado y el servicio finalizado se genera la liquidación pendiente.
    // Es idempotente: si la confirmación se repite, no se crea una segunda.
    if (accion.tipo === 'confirmar-saldo') {
      await this.liquidaciones.generarPendiente(servicioId);
    }
    return pago;
  }
}
