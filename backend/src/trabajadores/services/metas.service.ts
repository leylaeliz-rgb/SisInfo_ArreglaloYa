import { MetasTrabajadorRepository } from '../core/metas.repository';

export class MetasTrabajadorService {
  constructor(private readonly repositorio: MetasTrabajadorRepository) {}

  guardar(usuarioId: string, anio: number, mes: number, meta: number) {
    return this.repositorio.guardar(usuarioId, anio, mes, meta);
  }

  async progreso(usuarioId: string, anio: number, mes: number) {
    const { metaServicios, serviciosCompletados } = await this.repositorio.progreso(usuarioId, anio, mes);
    const porcentaje = metaServicios === null
      ? null
      : Math.round((serviciosCompletados * 100) / metaServicios);
    return { anio, mes, metaServicios, serviciosCompletados, porcentaje };
  }
}