import { Test } from '@nestjs/testing';
import type {
  AnticipoQrRegistrado,
  AnticipoQrRepository,
  ComprobanteAnticipoPendiente,
  DatosAnticipoQr,
  DatosQrGenerado,
} from '../core/anticipo-qr.repository';
import { PagoNoPermitido } from '../core/operaciones-pago';
import {
  EstadoQr,
  PASARELA_QR,
  PasarelaQrPort,
  RespuestaQr,
  SolicitudQr,
} from '../infrastructure/pasarela-qr.adapter';
import { AnticipoQrService } from './anticipo-qr.service';

const REPOSITORIO_ANTICIPO_QR = Symbol('REPOSITORIO_ANTICIPO_QR');

const pago: AnticipoQrRegistrado = {
  id: '31',
  servicio_id: '9',
  monto: '125.00',
  moneda: 'BOB',
  referencia_pasarela: 'qr-ref-abc123',
  qr_vence_en: new Date('2026-12-13T23:59:00Z'),
  estado: 'pendiente',
};

function repositorioConPago(): AnticipoQrRepository {
  return {
    obtenerDatosParaQr: jest.fn<() => Promise<DatosAnticipoQr>>(),
    registrarQrPendiente: jest.fn<
      (_servicioId: string, _usuarioId: string, _datos: DatosQrGenerado, _monto: string, _moneda: string) =>
        Promise<AnticipoQrRegistrado>
    >(),
    obtenerQr: jest.fn().mockResolvedValue(pago),
    actualizarEstadoQr: jest.fn().mockResolvedValue(pago),
    listarComprobantesPendientes: jest.fn<() => Promise<ComprobanteAnticipoPendiente[]>>(),
    revisarComprobante: jest.fn(),
  };
}

function crearPasarela(estado: Partial<EstadoQr> = {}): PasarelaQrPort {
  return {
    generar: jest.fn<(_solicitud: SolicitudQr) => Promise<RespuestaQr>>(),
    consultar: jest.fn().mockResolvedValue({
      referencia: pago.referencia_pasarela,
      monto: pago.monto,
      moneda: pago.moneda,
      estado: 'pendiente',
      ...estado,
    }),
  };
}

async function crearServicio(
  repositorio: AnticipoQrRepository,
  pasarela: PasarelaQrPort,
): Promise<AnticipoQrService> {
  const modulo = await Test.createTestingModule({
    providers: [
      { provide: REPOSITORIO_ANTICIPO_QR, useValue: repositorio },
      { provide: PASARELA_QR, useValue: pasarela },
      {
        provide: AnticipoQrService,
        useFactory: (repo: AnticipoQrRepository, gateway: PasarelaQrPort) =>
          new AnticipoQrService(repo, gateway),
        inject: [REPOSITORIO_ANTICIPO_QR, PASARELA_QR],
      },
    ],
  }).compile();
  return modulo.get(AnticipoQrService);
}

describe('validación del anticipo QR', () => {
  it('debe aceptar el estado cuando referencia, monto y moneda coinciden', async () => {
    const servicio = await crearServicio(repositorioConPago(), crearPasarela());

    await expect(servicio.consultarEstado('9', '4')).resolves.toMatchObject({
      referencia: 'qr-ref-abc123',
      monto: '125.00',
      moneda: 'BOB',
      estado_pasarela: 'pendiente',
    });
  });

  it('debe aceptar el monto cuando su representación numérica coincide en el límite de precisión', async () => {
    const servicio = await crearServicio(
      repositorioConPago(),
      crearPasarela({ monto: '125' }),
    );

    await expect(servicio.consultarEstado('9', '4')).resolves.toMatchObject({
      monto: '125.00',
      estado_pasarela: 'pendiente',
    });
  });

  it('debe rechazar la consulta cuando la referencia no coincide', async () => {
    const servicio = await crearServicio(
      repositorioConPago(),
      crearPasarela({ referencia: 'otra-referencia' }),
    );

    await expect(servicio.consultarEstado('9', '4')).rejects.toBeInstanceOf(PagoNoPermitido);
  });

  it('debe rechazar la consulta cuando el monto no coincide', async () => {
    const servicio = await crearServicio(
      repositorioConPago(),
      crearPasarela({ monto: '124.99' }),
    );

    await expect(servicio.consultarEstado('9', '4')).rejects.toBeInstanceOf(PagoNoPermitido);
  });

  it('debe rechazar la consulta cuando la moneda no coincide', async () => {
    const servicio = await crearServicio(
      repositorioConPago(),
      crearPasarela({ moneda: 'USD' }),
    );

    await expect(servicio.consultarEstado('9', '4')).rejects.toBeInstanceOf(PagoNoPermitido);
  });
});
