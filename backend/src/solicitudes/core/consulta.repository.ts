export interface CategoriaPreferida {
  categoria_id: string;
  codigo: string;
  nombre: string;
  cantidad_solicitudes: number;
}

export interface SolicitudesRepository {
  listar(usuarioId: string): Promise<Record<string, unknown>[]>;
  obtenerCategoriasPreferidas(usuarioId: string): Promise<CategoriaPreferida[]>;
}
