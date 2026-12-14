
export interface DatosAnticipoQr {
  servicioId: string;
  usuarioId: string;
  monto: string;
  moneda: string;
}

export interface DatosQrGenerado {
  referencia: string;
  qr: string;
  fechaVencimiento: Date;
}

export interface AnticipoQrRegistrado {
  id: string;
  servicio_id: string;
  monto: string;
  moneda: string;
  referencia_pasarela: string;
  qr_vence_en: Date;
  estado: 'pendiente' | 'confirmado' | 'vencido';
}

export interface ComprobanteAnticipoPendiente {
  pago_id: string;
  comprobante_id: string;
  servicio_id: string;
  cliente: string;
  titulo: string;
  monto: string;
  moneda: string;
  nombre_archivo: string;
  subido_en: Date;
}

export interface ResultadoRevisionComprobanteAnticipo {
  pago_id: string;
  estado_pago: 'pendiente' | 'vencido' | 'confirmado';
  estado_comprobante: 'aprobado' | 'rechazado';
}

export interface AnticipoQrRepository {
  obtenerDatosParaQr(
    servicioId: string,
    usuarioId: string,
  ): Promise<DatosAnticipoQr>;

  registrarQrPendiente(
    servicioId: string,
    usuarioId: string,
    datos: DatosQrGenerado,
    monto: string,
    moneda: string,
  ): Promise<AnticipoQrRegistrado>;

  obtenerQr(
    servicioId: string,
    usuarioId: string,
  ): Promise<AnticipoQrRegistrado | null>;
  
  actualizarEstadoQr(
    servicioId: string,
    usuarioId: string,
    referencia: string,
    estado: 'confirmado' | 'vencido',
  ): Promise<AnticipoQrRegistrado | null>;

  listarComprobantesPendientes(): Promise<ComprobanteAnticipoPendiente[]>;

  revisarComprobante(
    pagoId: string,
    comprobanteId: string,
    administradorId: string,
    recibido: boolean,
  ): Promise<ResultadoRevisionComprobanteAnticipo | null>;
}
