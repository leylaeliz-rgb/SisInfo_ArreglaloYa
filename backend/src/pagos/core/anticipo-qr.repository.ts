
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
}
