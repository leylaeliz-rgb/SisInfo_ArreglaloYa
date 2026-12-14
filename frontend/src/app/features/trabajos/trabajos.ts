import { Adjuntos } from '../../shared/adjuntos';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Pantalla } from '../../shared/pantalla';
import { Feedback } from '../../shared/feedback';
import { AnticipoQr, Liquidacion, Servicio, Precio } from '../../core/services/proyecto-api.service';
import { seguimientoPagos } from '../../shared/seguimiento-pagos';

@Component({
  imports: [FormsModule, CurrencyPipe, DatePipe, Feedback, Adjuntos],
  templateUrl: './trabajos.html',
})
export class TrabajosPage extends Pantalla implements OnInit {
  servicios: Servicio[] = [];
  seleccionado: Servicio | null = null;
  filtro = '';
  accion = '';
  manoObra = 0;
  materiales = 0;
  transporte = 0;
  justificacion = '';
  fecha = '';
  metodo = 'efectivo';
  conforme = false;
  estrellas = 5;
  comentario = '';
  tipo = 'tecnico';
  enlace = '';
  referencias: { valoracion: number; descripcion: string }[] | null = null;
  anticiposQr: Record<string, AnticipoQr> = {};
  liquidaciones: Liquidacion[] = [];

  ngOnInit() { void this.actualizar(); }
  actualizar() { return this.realizar(() => this.cargar(), ''); }
  async cargar() {
    const datos = await this.api.get<Servicio[]>('/panel/servicios');
    this.servicios = datos;
    if (this.auth.rolActivo() === 'trabajador') {
      this.liquidaciones = await this.api.liquidacionesDelTrabajador();
    }
    if (this.seleccionado) this.seleccionado = datos.find(s => s.id === this.seleccionado?.id) ?? null;
  }
  get resumenLiquidaciones(): { moneda: string; pendiente: number; pagada: number }[] {
    const totales = new Map<string, { pendiente: number; pagada: number }>();
    for (const liquidacion of this.liquidaciones) {
      const total = totales.get(liquidacion.moneda) ?? { pendiente: 0, pagada: 0 };
      const montoCentavos = Math.round(Number(liquidacion.monto_transferir) * 100);
      if (liquidacion.estado === 'pendiente') total.pendiente += montoCentavos;
      else total.pagada += montoCentavos;
      totales.set(liquidacion.moneda, total);
    }
    return Array.from(totales, ([moneda, total]) => ({
      moneda,
      pendiente: total.pendiente / 100,
      pagada: total.pagada / 100,
    }));
  }
  get visibles() { return this.servicios.filter(s => !this.filtro || s.estado === this.filtro); }
  get esCliente() { return this.auth.rolActivo() === 'cliente'; }
  pago(s: Servicio, tipo: string) { return s.pagos.find(p => p.tipo === tipo); }
  seguimiento(s: Servicio) { return seguimientoPagos(s); }
  pendientes(s: Servicio) { return s.precios.filter(p => p.estado === 'pendiente'); }
  abrir(s: Servicio) {
    this.seleccionado = s; this.accion = ''; this.enlace = ''; this.referencias = null;
    if (this.esCliente && this.pago(s, 'anticipo')) void this.consultarAnticipoQr(s);
  }
  qr(s: Servicio): AnticipoQr | undefined { return this.anticiposQr[s.id]; }
  qrDePrueba(s: Servicio) { return this.qr(s)?.qr?.startsWith('QR-DE-PRUEBA:') ?? false; }
  async consultarAnticipoQr(s: Servicio) {
    return this.realizar(async () => {
      const estado = await this.api.consultarAnticipoQr(s.id);
      this.anticiposQr = { ...this.anticiposQr, [s.id]: { ...this.qr(s), ...estado } };
      if (estado.estado !== this.pago(s, 'anticipo')?.estado) await this.cargar();
    }, '');
  }
  generarAnticipoQr(s: Servicio) {
    return this.realizar(async () => {
      const qr = await this.api.generarAnticipoQr(s.id);
      this.anticiposQr = { ...this.anticiposQr, [s.id]: qr };
      await this.cargar();
    }, 'Solicitud de QR generada. Confirma el pago en la pasarela.');
  }
  formulario(accion: string) {
    this.accion = accion; this.justificacion = ''; this.comentario = ''; this.conforme = false;
    this.fecha = ''; this.manoObra = 0; this.materiales = 0; this.transporte = 0;
  }

  ejecutar(metodo: 'POST' | 'PUT' | 'DELETE', ruta: string, cuerpo?: unknown, mensaje = 'Operación registrada.') {
    return this.realizar(async () => {
      await this.api.enviar(metodo, ruta, cuerpo);
      this.accion = '';
      await this.cargar();
    }, mensaje);
  }

  decidir(s: Servicio, p: Precio, aceptar: boolean) {
    if (!confirm(aceptar ? '¿Aceptar este precio?' : 'Rechazar el precio cancelará el servicio. ¿Continuar?')) return;
    const ruta = '/servicios/' + s.id + (aceptar && p.tipo === 'incrementado' ? '/incrementos/' : '/precios/') +
      p.id + (aceptar ? '/aceptacion' : '/rechazo');
    void this.ejecutar('PUT', ruta);
  }

  iniciar(s: Servicio) { void this.ejecutar('PUT', '/servicios/' + s.id + '/inicio'); }
  finalizar(s: Servicio) {
    if (confirm('¿El trabajo está terminado?')) void this.ejecutar('PUT', '/servicios/' + s.id + '/finalizacion');
  }
  anticipo(s: Servicio) {
    if (confirm('Se solicitará el QR de anticipo configurado en este entorno. ¿Continuar?')) {
      void this.generarAnticipoQr(s);
    }
  }
  recepcion(s: Servicio) {
    if (confirm('¿Confirmas que recibiste el saldo del cliente?')) {
      void this.ejecutar('PUT', '/pagos/' + s.id + '/saldo/recepcion');
    }
  }
  cancelar(s: Servicio) {
    if (!confirm('¿Cancelar el servicio? El tratamiento del anticipo depende de la anticipación a la visita.')) return;
    if (this.esCliente) void this.ejecutar('DELETE', '/servicios/' + s.id);
    else this.formulario('cancelar');
  }

  guardar() {
    const s = this.seleccionado;
    if (!s) return;
    const prefijo = '/servicios/' + s.id;
    switch (this.accion) {
      case 'precio':
        void this.ejecutar('POST', prefijo + '/precios', {
          manoObra: String(this.manoObra), materiales: String(this.materiales), transporte: String(this.transporte),
        }); break;
      case 'incremento':
        void this.ejecutar('POST', prefijo + '/incrementos', {
          manoObra: String(this.manoObra), materiales: String(this.materiales), justificacion: this.justificacion,
        }); break;
      case 'visita': {
        const fecha = new Date(this.fecha);
        if (!this.fecha || !Number.isFinite(fecha.getTime()) || fecha.getTime() <= Date.now()) {
          this.error.set('Selecciona una fecha futura.'); return;
        }
        void this.ejecutar('PUT', prefijo + '/visita', { fecha: fecha.toISOString() }); break;
      }
      case 'saldo':
        void this.ejecutar('PUT', '/pagos/' + s.id + '/saldo', { metodo: this.metodo, conforme: this.conforme }); break;
      case 'calificar':
        void this.ejecutar('PUT', '/calificaciones/' + s.id, { estrellas: this.estrellas, comentario: this.comentario }); break;
      case 'evaluar':
        void this.ejecutar('PUT', '/calificaciones/servicios/' + s.id + '/evaluacion-interna', {
          valoracion: this.estrellas, descripcion: this.comentario,
        }); break;
      case 'reclamo':
        void this.ejecutar('POST', '/reclamos/servicios/' + s.id, {
          tipo: this.tipo, descripcion: this.comentario,
        }, 'Reclamo presentado. Puedes seguirlo en Incidencias.'); break;
      case 'cancelar':
        void this.ejecutar('PUT', prefijo + '/cancelacion-trabajador', { motivo: this.justificacion }); break;
    }
  }

  consultarReferencias(s: Servicio) {
    void this.realizar(async () => {
      this.referencias = await this.api.get('/calificaciones/clientes/' + s.cliente_id + '/evaluaciones-internas');
    }, '');
  }

  contacto(s: Servicio) {
    void this.realizar(async () => {
      const dato = await this.api.get<{ enlace: string }>('/servicios/' + s.id + '/contacto');
      this.enlace = dato.enlace;
    }, '');
  }
}
