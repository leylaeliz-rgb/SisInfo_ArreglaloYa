export interface Liquidacion {
  id: string;
  servicio_id: string;
  trabajador_id: string;
  moneda: string;
  precio_final: string;
  anticipo_cobrado: string;
  porcentaje_comision: string;
  monto_comision: string;
  monto_transferir: string;
  estado: 'pendiente' | 'pagada';
  referencia_transferencia: string | null;
  pagada_por: string | null;
  pagada_en: Date | null;
  creada_en: Date;
}

export class LiquidacionInaccesible extends Error {}

export interface FiltroLiquidaciones {
  /** Si se indica, solo devuelve las liquidaciones de ese trabajador. */
  trabajadorId?: string;
  estado?: string;
}

export interface LiquidacionesRepository {
  /** Crea la liquidación pendiente del servicio (una sola) o devuelve la ya existente. */
  generarPendiente(servicioId: string): Promise<Liquidacion | undefined>;
  listar(filtro: FiltroLiquidaciones): Promise<Liquidacion[]>;
  obtener(id: string, trabajadorId?: string): Promise<Liquidacion | undefined>;
  /** Registra la transferencia solo si sigue pendiente; si ya estaba pagada devuelve la original. */
  registrarTransferencia(id: string, referencia: string, administradorId: string): Promise<Liquidacion | undefined>;
}
