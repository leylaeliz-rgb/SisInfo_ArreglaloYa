import { Liquidacion, LiquidacionInaccesible, LiquidacionesRepository } from '../core/liquidaciones';

export class LiquidacionesService {
  constructor(private readonly repositorio: LiquidacionesRepository) {}

  /** Se llama al confirmarse el saldo. Es idempotente: repetirla no crea otra liquidación. */
  generarPendiente(servicioId: string) {
    return this.repositorio.generarPendiente(servicioId);
  }

  delTrabajador(trabajadorId: string, estado?: string) {
    return this.repositorio.listar({ trabajadorId, estado });
  }

  todas(estado?: string) {
    return this.repositorio.listar({ estado });
  }

  /** `trabajadorId` limita el acceso a las liquidaciones propias; sin él (administración) ve cualquiera. */
  async obtener(id: string, trabajadorId?: string): Promise<Liquidacion> {
    const liquidacion = await this.repositorio.obtener(id, trabajadorId);
    if (!liquidacion) throw new LiquidacionInaccesible('No se encontró la liquidación.');
    return liquidacion;
  }

  async registrarTransferencia(id: string, referencia: string, administradorId: string): Promise<Liquidacion> {
    const liquidacion = await this.repositorio.registrarTransferencia(id, referencia, administradorId);
    if (!liquidacion) throw new LiquidacionInaccesible('No se encontró la liquidación.');
    return liquidacion;
  }
}
