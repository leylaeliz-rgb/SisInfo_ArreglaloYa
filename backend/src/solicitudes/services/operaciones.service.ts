import { OperacionesSolicitudesRepository } from '../core/operaciones.repository';

export class OperacionesSolicitudesService {
  constructor(private readonly repositorio: OperacionesSolicitudesRepository) {}

  publicar(usuarioId: string, categoriaId: string, zonaId: string, titulo: string, descripcion: string, urgente: boolean) {
    return this.repositorio.publicar(usuarioId, categoriaId, zonaId, titulo, descripcion, urgente);
  }

  editar(usuarioId: string, recursoId: string, titulo: string, descripcion: string) {
    return this.repositorio.editar(usuarioId, recursoId, titulo, descripcion);
  }

  cancelar(usuarioId: string, recursoId: string, motivo: string) {
    return this.repositorio.cancelar(usuarioId, recursoId, motivo);
  }

  publicarDirecta(usuarioId: string, recursoId: string, categoriaId: string, zonaId: string, titulo: string, descripcion: string, urgente: boolean) {
    return this.repositorio.publicarDirecta(usuarioId, recursoId, categoriaId, zonaId, titulo, descripcion, urgente);
  }

  explorar(usuarioId: string, pagina: number, limite: number) {
    return this.repositorio.explorar(usuarioId, pagina, limite);
  }
}
