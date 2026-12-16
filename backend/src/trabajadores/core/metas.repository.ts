export interface ProgresoMetaDatos {
  metaServicios: number | null;   // null si no hay meta ese mes
  serviciosCompletados: number;
}

export interface MetasTrabajadorRepository {
  guardar(usuarioId: string, anio: number, mes: number, meta: number): Promise<boolean>;
  progreso(usuarioId: string, anio: number, mes: number): Promise<ProgresoMetaDatos>;
}