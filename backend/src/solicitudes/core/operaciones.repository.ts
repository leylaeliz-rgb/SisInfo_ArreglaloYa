export interface ResultadoSolicitudes {
  id?: string;
  [campo: string]: unknown;
}
//define qué datos necesita el backend de la solicitud anterior para poder repetirla

export interface SolicitudParaRepetir {
  titulo: string;
  descripcion: string;
  categoria_id: string;
  zona_id: string;
  urgente: boolean;
  modalidad: 'publica' | 'directa';
  trabajador_destino_id: string | null;
}


export interface OperacionesSolicitudesRepository {
  buscarOrigenParaRepetir(
    usuarioId: string,
    solicitudId: string,
  ): Promise<SolicitudParaRepetir | undefined>;


  publicar(usuarioId: string, categoriaId: string, zonaId: string, titulo: string, descripcion: string, urgente: boolean): Promise<ResultadoSolicitudes | undefined>;
  editar(usuarioId: string, recursoId: string, titulo: string, descripcion: string): Promise<ResultadoSolicitudes | undefined>;
  cancelar(usuarioId: string, recursoId: string, motivo: string): Promise<ResultadoSolicitudes | undefined>;

  publicarDirecta(usuarioId: string, recursoId: string, categoriaId: string, zonaId: string, titulo: string, descripcion: string, urgente: boolean): Promise<ResultadoSolicitudes | undefined>;

  explorar(usuarioId: string, pagina: number, limite: number): Promise<ResultadoSolicitudes[]>;
}
