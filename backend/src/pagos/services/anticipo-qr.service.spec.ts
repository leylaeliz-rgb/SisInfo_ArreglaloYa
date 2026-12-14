import {
  AnticipoQrRegistrado,
  AnticipoQrRepository,
  ComprobanteAnticipoPendiente,
  DatosAnticipoQr,
  DatosQrGenerado,
  ResultadoRevisionComprobanteAnticipo,
} from '../core/anticipo-qr.repository';
import { PagoNoPermitido } from '../core/operaciones-pago';
import {
  EstadoQr, OperacionQrNoEncontrada, PasarelaQrPort, RespuestaQr, SolicitudQr,
} from '../infrastructure/pasarela-qr.adapter';
import { AnticipoQrService } from './anticipo-qr.service';

class RepositorioFalso implements AnticipoQrRepository {
  resultado: ResultadoRevisionComprobanteAnticipo | null = null;
  pagoQr: AnticipoQrRegistrado | null = null;
  argumentosRevision: [string, string, string, boolean] | null = null;

  obtenerDatosParaQr(): Promise<DatosAnticipoQr> { throw new Error('No utilizado'); }
  registrarQrPendiente(
    _servicioId: string, _usuarioId: string, _datos: DatosQrGenerado, _monto: string, _moneda: string,
  ): Promise<AnticipoQrRegistrado> { throw new Error('No utilizado'); }
  obtenerQr(): Promise<AnticipoQrRegistrado | null> { return Promise.resolve(this.pagoQr); }
  actualizarEstadoQr(): Promise<AnticipoQrRegistrado | null> { throw new Error('No utilizado'); }
  listarComprobantesPendientes(): Promise<ComprobanteAnticipoPendiente[]> { return Promise.resolve([]); }

  revisarComprobante(
    pagoId: string, comprobanteId: string, administradorId: string, recibido: boolean,
  ): Promise<ResultadoRevisionComprobanteAnticipo | null> {
    this.argumentosRevision = [pagoId, comprobanteId, administradorId, recibido];
    return Promise.resolve(this.resultado);
  }
}

const pasarela: PasarelaQrPort = {
  generar(_solicitud: SolicitudQr): Promise<RespuestaQr> { throw new Error('No utilizado'); },
  consultar(_referencia: string): Promise<EstadoQr> { throw new Error('No utilizado'); },
};

describe('AnticipoQrService.revisarComprobante', () => {
  it('registra la confirmación administrativa cuando el anticipo llegó', async () => {
    const repo = new RepositorioFalso();
    const respuesta: ResultadoRevisionComprobanteAnticipo = {
      pago_id: '15',
      estado_pago: 'confirmado',
      estado_comprobante: 'aprobado',
    };
    repo.resultado = respuesta;
    const servicio = new AnticipoQrService(repo, pasarela);

    await expect(servicio.revisarComprobante('15', '24', '3', true)).resolves.toEqual(respuesta);
    expect(repo.argumentosRevision).toEqual(['15', '24', '3', true]);
  });

  describe('AnticipoQrService.consultarEstado', () => {
    it('conserva el estado guardado y permite revisar el comprobante si se reinició la pasarela de prueba', async () => {
      const repo = new RepositorioFalso();
      repo.pagoQr = {
        id: '15',
        servicio_id: '8',
        monto: '125.00',
        moneda: 'BOB',
        referencia_pasarela: 'qr-ref',
        qr_vence_en: new Date('2026-12-13T23:59:00Z'),
        estado: 'pendiente',
      };
      const pasarelaReiniciada: PasarelaQrPort = {
        ...pasarela,
        consultar: async () => { throw new OperacionQrNoEncontrada(); },
      };
      const servicio = new AnticipoQrService(repo, pasarelaReiniciada);

      await expect(servicio.consultarEstado('8', '3')).resolves.toMatchObject({
        pago_id: '15',
        estado: 'pendiente',
        estado_pasarela: 'no_disponible',
      });
    });
  });

  it('informa conflicto si el comprobante ya no está disponible para revisar', async () => {
    const servicio = new AnticipoQrService(new RepositorioFalso(), pasarela);

    await expect(servicio.revisarComprobante('15', '24', '3', false))
      .rejects.toBeInstanceOf(PagoNoPermitido);
  });
});
