
import {
  AnticipoQrRepository,
} from '../core/anticipo-qr.repository';

import {
  PasarelaQrPort,
} from '../infrastructure/pasarela-qr.adapter';

import { PagoNoPermitido } from '../core/operaciones-pago';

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

  async consultarEstado(servicioId: string, usuarioId: string) {
  const pago = await this.repositorio.obtenerQr(servicioId, usuarioId);

  if (!pago) {
    throw new PagoNoPermitido(
      'No existe un QR de anticipo para este servicio.',
    );
  }

  const estadoPasarela = await this.pasarela.consultar(
    pago.referencia_pasarela,
  );

  // Verificamos que la pasarela consulte la misma operación.
  if (estadoPasarela.referencia !== pago.referencia_pasarela) {
    throw new PagoNoPermitido(
      'La referencia de la pasarela no coincide con el pago registrado.',
    );
  }

  // Verificamos que el monto y la moneda sean los mismos.
  if (
    estadoPasarela.monto !== pago.monto ||
    estadoPasarela.moneda !== pago.moneda
  ) {
    throw new PagoNoPermitido(
      'El monto o la moneda informados por la pasarela no coinciden.',
    );
  }

  return {
    pago_id: pago.id,
    servicio_id: pago.servicio_id,
    monto: pago.monto,
    moneda: pago.moneda,
    referencia: pago.referencia_pasarela,
    estado_local: pago.estado,
    estado_pasarela: estadoPasarela.estado,
    fecha_vencimiento: pago.qr_vence_en,
  };
}
}
