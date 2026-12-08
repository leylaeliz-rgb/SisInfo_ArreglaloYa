
import {
  AnticipoQrRepository,
} from '../core/anticipo-qr.repository';

import {
  PasarelaQrPort,
} from '../infrastructure/pasarela-qr.adapter';

export class AnticipoQrService {
  constructor(
    private readonly repositorio: AnticipoQrRepository,
    private readonly pasarela: PasarelaQrPort,
  ) {}

  async generar(servicioId: string, usuarioId: string) {
    // 1. Obtener el monto y la moneda desde PostgreSQL.
    const datos = await this.repositorio.obtenerDatosParaQr(
      servicioId,
      usuarioId,
    );

    // 2. Solicitar la generación del QR.
    const respuestaQr = await this.pasarela.generar({
      monto: datos.monto,
      moneda: datos.moneda,
      descripcion: `Anticipo del servicio ${servicioId}`,
    });

    // 3. Guardar el pago como pendiente.
    const pago = await this.repositorio.registrarQrPendiente(
      servicioId,
      usuarioId,
      {
        referencia: respuestaQr.referencia,
        qr: respuestaQr.qr,
        fechaVencimiento: respuestaQr.fechaVencimiento,
      },
      datos.monto,
      datos.moneda,
    );

    // 4. Devolver los datos necesarios para el frontend.
    return {
      ...pago,
      qr: respuestaQr.qr,
      fecha_vencimiento: respuestaQr.fechaVencimiento,
    };
  }
}
