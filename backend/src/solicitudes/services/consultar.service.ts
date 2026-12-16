import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { CategoriaPreferida, SolicitudesRepository } from '../core/consulta.repository';

@Injectable()
export class ConsultarSolicitudesService {
  constructor(
    @Inject('SolicitudesRepository')
    private readonly repo: SolicitudesRepository,
  ) {}

  listar(usuarioId: string) {
    return this.repo.listar(usuarioId);
  }

  async obtenerCategoriasPreferidas(usuarioId: string): Promise<CategoriaPreferida[]> {
    if (!usuarioId || !/^\d+$/.test(String(usuarioId))) {
      throw new BadRequestException('Identificador de cliente inválido.');
    }
    return this.repo.obtenerCategoriasPreferidas(usuarioId);
  }
}