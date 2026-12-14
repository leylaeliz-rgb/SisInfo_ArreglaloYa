
export interface SolicitudQr {
  monto: string;
  moneda: string;
  descripcion: string;
}

export interface RespuestaQr {
  referencia: string;
  qr: string;
  fechaVencimiento: Date;
}

export interface EstadoQr {
  referencia: string;
  monto: string;
  moneda: string;
  estado: 'pendiente' | 'confirmado' | 'rechazado' | 'vencido';
}

export interface PasarelaQrPort {
  generar(solicitud: SolicitudQr): Promise<RespuestaQr>;

  consultar(referencia: string): Promise<EstadoQr>;
}

export class OperacionQrNoEncontrada extends Error {}

export const PASARELA_QR = Symbol('PASARELA_QR');

import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';

@Injectable()
export class PasarelaQrPruebaAdapter implements PasarelaQrPort {
  private readonly operaciones = new Map<
    string,
    EstadoQr
  >();

  async generar(solicitud: SolicitudQr): Promise<RespuestaQr> {
    const referencia = randomUUID();

    const fechaVencimiento = new Date(
      Date.now() + 10 * 60 * 1000,
    );
    this.vencimientos.set(referencia, fechaVencimiento.getTime());

    this.operaciones.set(referencia, {
      referencia,
      monto: solicitud.monto,
      moneda: solicitud.moneda,
      estado: 'pendiente',
    });

    return {
      referencia,
      qr: `QR-DE-PRUEBA:${referencia}`,
      fechaVencimiento,
    };
  }

  async consultar(referencia: string): Promise<EstadoQr> {
    const operacion = this.operaciones.get(referencia);

    if (!operacion) {
      throw new OperacionQrNoEncontrada(
        'La operación no está disponible en la pasarela QR de prueba.',
      );
    }

    if (Date.now() >= this.obtenerVencimiento(referencia)) {
      operacion.estado = 'vencido';
    }

    return operacion;
  }

  private vencimientos = new Map<string, number>();

  private obtenerVencimiento(referencia: string): number {
    return this.vencimientos.get(referencia) ?? 0;
  }
}
