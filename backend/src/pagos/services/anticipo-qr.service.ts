import { Inject, Injectable } from '@nestjs/common';

import type {
  AnticipoQrRepository,
  ComprobanteAnticipoPendiente,
  ResultadoRevisionComprobanteAnticipo,
} from '../core/anticipo-qr.repository';

import { PagoNoPermitido } from '../core/operaciones-pago';

import {
  PASARELA_QR,
  OperacionQrNoEncontrada,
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

  listarComprobantesPendientes(): Promise<ComprobanteAnticipoPendiente[]> {
    return this.repositorio.listarComprobantesPendientes();
  }

  async revisarComprobante(
    pagoId: string,
    comprobanteId: string,
    administradorId: string,
    recibido: boolean,
  ): Promise<ResultadoRevisionComprobanteAnticipo> {
    const pago = await this.repositorio.revisarComprobante(
      pagoId,
      comprobanteId,
      administradorId,
      recibido,
    );
    if (!pago) {
      throw new PagoNoPermitido(
        'El comprobante ya fue revisado o el anticipo no está pendiente.',
      );
    }
    return pago;
  }

async consultarEstado(servicioId: string, usuarioId: string) {
  const pago = await this.repositorio.obtenerQr(servicioId, usuarioId);

  if (!pago) {
    throw new PagoNoPermitido(
      'No existe un QR de anticipo para este servicio.',
    );
  }

  // El adaptador de prueba guarda sus operaciones en memoria y las pierde al reiniciar.
  let estadoPasarela;
  try {
    estadoPasarela = await this.pasarela.consultar(pago.referencia_pasarela);
  } catch (error) {
    if (!(error instanceof OperacionQrNoEncontrada)) throw error;
    return {
      pago_id: pago.id,
      servicio_id: pago.servicio_id,
      monto: pago.monto,
      moneda: pago.moneda,
      referencia: pago.referencia_pasarela,
      estado: pago.estado,
      estado_pasarela: 'no_disponible',
      fecha_vencimiento: pago.qr_vence_en,
    };
  }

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
