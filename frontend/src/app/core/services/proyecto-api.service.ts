import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface Opcion { id: string; nombre: string; codigo?: string; tipo?: string; }
export interface Franja { dia: number; inicio: string; fin: string; }
export interface Profesional {
  id: string; descripcion: string | null; zona_base_id: string; disponible: boolean;
  estado_verificacion: string; categorias: string[]; zonas: string[]; franjas: Franja[];
}

export interface ProgresoMeta {
  anio: number;
  mes: number;
  metaServicios: number | null;
  serviciosCompletados: number;
  porcentaje: number | null;
} // que forma tiene la respuesta del backend, este es el jason que devuelve
//progreso en nest js, null son los casos sin meta

export interface Documento {
  id: string;
  tipo: string;
  nombre: string;
  fechaVencimiento?: string | null;
  estadoRevision?: string;
  estadoVigencia?: 'vigente' | 'por_vencer' | 'vencido' | 'reemplazado';
  diasRestantes?: number | null;
  obligatorio?: boolean;
}
export interface AlertaDocumento {
  documento_id: string;
  trabajador_id: string;
  trabajador: string;
  tipo_documento: string;
  nombre_tipo: string;
  nombre_archivo: string;
  obligatorio: boolean;
  estado_revision: string;
  fecha_vencimiento: string | null;
  dias_restantes: number | null;
  estado_vigencia: 'vigente' | 'por_vencer' | 'vencido';
}
export interface Verificacion {
  id: string; estado: string; motivo_decision: string | null; nombre_completo: string;
  documentos: Documento[]; criterios: { criterio: string; resultado: string; observaciones: string }[];
}
export interface Solicitud {
  id: string; titulo: string; descripcion: string; estado?: string; categoria_id: string;
  zona_id: string; urgente: boolean;
}
export interface Trabajador {
  id: string; nombre_completo: string; descripcion: string | null;
  zona_base_id: string; zona: string; especialidades: string[];
}
export interface Precio { id: string; tipo: string; estado: string; total: string; justificacion: string | null; }
export interface Pago { id: string; tipo: string; estado: string; monto: string; metodo: string; }
export interface AnticipoQr {
  pago_id: string; servicio_id: string; monto: string; moneda: string;
  referencia: string; estado: string; estado_pasarela: string;
  qr?: string; fecha_vencimiento: string | null;
}
export interface ComprobanteAnticipoPendiente {
  pago_id: string; comprobante_id: string; servicio_id: string;
  cliente: string; titulo: string; monto: string; moneda: string;
  nombre_archivo: string; subido_en: string;
}
interface AnticipoQrGenerado {
  id: string; servicio_id: string; monto: string; moneda: string;
  referencia_pasarela: string; estado: string; qr: string; fecha_vencimiento: string;
}
export interface Liquidacion {
  id: string; servicio_id: string; trabajador_id: string; moneda: string;
  precio_final: string; anticipo_cobrado: string; porcentaje_comision: string;
  monto_comision: string; monto_transferir: string; estado: 'pendiente' | 'pagada';
  referencia_transferencia: string | null; pagada_en: string | null; creada_en: string;
}
export interface Servicio {
  id: string; estado: string; cliente_id: string; trabajador_id: string; titulo: string;
  cliente: string; trabajador: string; fecha_visita: string | null;
  total_acordado: string | null; monto_anticipo: string | null; monto_saldo: string | null;
  monto_comision: string | null; precios: Precio[]; pagos: Pago[];
}
export interface Oferta {
  id: string; solicitud_id: string; trabajador_id: string; trabajador: string; cliente_id: string;
  titulo: string; estado: string; estado_solicitud: string; monto_estimado_total: string; moneda: string;
  condiciones: string | null;
  enviada_en: string;
  reputacion_promedio: number | null;
  reputacion_total: number;
}
export interface Reclamo {
  id: string; servicio_id: string; titulo: string; descripcion: string; tipo: string;
  estado: string; resultado: string | null; cliente: string;
  escalado_en?: string | null;
  asignado_a?: string | null;
  responsable_nombre?: string | null;
}

export interface HistorialAsignacionReclamo {
  id?: string;
  reclamo_id: string;
  responsable_anterior: string | null;
  responsable_nuevo: string;
  cambiado_por: string;
  origen: string;
  motivo: string;
  cambiado_en: string;
}
export interface Apelacion {
  id: string; estado: string; motivo: string; decision: string | null; nombre_completo: string;
  suspension_id: string | null; solicitud_verificacion_id: string | null;
}
export interface Suspension {
  id: string; estado: string; motivo: string; duracion_dias: number; inicia_en: string; termina_en: string;
}

@Injectable({ providedIn: 'root' })
export class ProyectoApi {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiUrl;

  get<T>(ruta: string): Promise<T> {
    return firstValueFrom(this.http.get<T>(this.base + ruta));
  }

  enviar<T = unknown>(metodo: 'POST' | 'PUT' | 'PATCH' | 'DELETE', ruta: string, body?: unknown): Promise<T> {
    return firstValueFrom(this.http.request<T>(metodo, this.base + ruta, { body }));
  }

  async generarAnticipoQr(servicioId: string): Promise<AnticipoQr> {
    const pago = await this.enviar<AnticipoQrGenerado>('POST', '/pagos/' + servicioId + '/anticipo/qr');
    return {
      pago_id: pago.id,
      servicio_id: pago.servicio_id,
      monto: pago.monto,
      moneda: pago.moneda,
      referencia: pago.referencia_pasarela,
      estado: pago.estado,
      estado_pasarela: pago.estado,
      qr: pago.qr,
      fecha_vencimiento: pago.fecha_vencimiento,
    };
  }

  consultarAnticipoQr(servicioId: string): Promise<AnticipoQr> {
    return this.get('/pagos/' + servicioId + '/anticipo/qr');
  }

  liquidacionesDelTrabajador(): Promise<Liquidacion[]> {
    return this.get('/liquidaciones/me');
  }

  liquidacionesPendientes(): Promise<Liquidacion[]> {
    return this.get('/liquidaciones?estado=pendiente');
  }

  registrarTransferencia(id: string, referencia: string): Promise<Liquidacion> {
    return this.enviar('PUT', '/liquidaciones/' + id + '/transferencia', { referencia });
  }

  async descargar(id: string) {
    const archivo = await firstValueFrom(this.http.get(this.base + '/verificaciones/documentos/' + id, { responseType: 'blob' }));
    const url = URL.createObjectURL(archivo);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = 'documento-' + id;
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
