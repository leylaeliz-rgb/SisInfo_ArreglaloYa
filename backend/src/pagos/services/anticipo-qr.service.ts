import { Inject, Injectable } from '@nestjs/common';

import type {
  AnticipoQrRepository,
} from '../core/anticipo-qr.repository';

import { PagoNoPermitido } from '../core/operaciones-pago';

import {
  PASARELA_QR,
} from '../infrastructure/pasarela-qr.adapter';

import type {
  PasarelaQrPort,
} from '../infrastructure/pasarela-qr.adapter';

@Injectable()
export class AnticipoQrService {
  constructor(
    private readonly repositorio: AnticipoQrRepository,
     @Inject(PASARELA_QR) private readonly pasarela: PasarelaQrPort,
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

  // Consultamos el estado directamente en la pasarela.
  const estadoPasarela = await this.pasarela.consultar(
    pago.referencia_pasarela,
  );

  // Validamos la referencia.
  if (estadoPasarela.referencia !== pago.referencia_pasarela) {
    throw new PagoNoPermitido(
      'La referencia de la pasarela no coincide con el pago registrado.',
    );
  }

  // Validamos monto y moneda.
  if (
    Number(estadoPasarela.monto) !== Number(pago.monto) ||
    estadoPasarela.moneda !== pago.moneda
  ) {
    throw new PagoNoPermitido(
      'El monto o la moneda informados por la pasarela no coinciden.',
    );
  }

  let pagoActualizado = pago;

  // Solo cambiamos el estado cuando la pasarela informa
  // que el pago fue confirmado o venció.
  if (
    estadoPasarela.estado === 'confirmado' ||
    estadoPasarela.estado === 'vencido'
  ) {
    const resultado = await this.repositorio.actualizarEstadoQr(
      servicioId,
      usuarioId,
      pago.referencia_pasarela,
      estadoPasarela.estado,
    );

    if (!resultado) {
      throw new PagoNoPermitido(
        'No se pudo actualizar el anticipo registrado.',
      );
    }

    pagoActualizado = resultado;
  }

  if (estadoPasarela.estado === 'rechazado') {
    throw new PagoNoPermitido(
      'La pasarela rechazó el pago del anticipo.',
    );
  }

  return {
    pago_id: pagoActualizado.id,
    servicio_id: pagoActualizado.servicio_id,
    monto: pagoActualizado.monto,
    moneda: pagoActualizado.moneda,
    referencia: pagoActualizado.referencia_pasarela,
    estado: pagoActualizado.estado,
    estado_pasarela: estadoPasarela.estado,
    fecha_vencimiento: pagoActualizado.qr_vence_en,
  };
}
}
