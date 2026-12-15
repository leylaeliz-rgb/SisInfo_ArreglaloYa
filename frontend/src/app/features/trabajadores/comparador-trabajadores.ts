import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Pantalla } from '../../shared/pantalla';
import { Feedback } from '../../shared/feedback';
import { Trabajador } from '../../core/services/proyecto-api.service';

@Component({
  imports: [FormsModule, Feedback],
  template: `
    <header class="encabezado-pagina">
      <div>
        <p class="sobre-titulo">ELIGE CON INFORMACIÓN</p>
        <h1>Comparar trabajadores</h1>
        <p>Selecciona dos profesionales para revisar sus características en una misma vista.</p>
      </div>
      <button class="btn-comparador-accion" type="button" [disabled]="ocupado()" (click)="realizar(cargar.bind(this), '')">Actualizar lista</button>
    </header>

    <app-feedback [error]="error()" [mensaje]="mensaje()" [ocupado]="ocupado()" />

    @if (ocupado() && !trabajadores.length) {
      <section class="tarjeta"><p class="vacio" role="status">Cargando trabajadores disponibles...</p></section>
    } @else if (!trabajadores.length) {
      <section class="tarjeta">
        <h2>No hay trabajadores para comparar</h2>
        <p>Por el momento no hay profesionales aprobados y disponibles. Vuelve a intentarlo más tarde.</p>
      </section>
    } @else {
      <section class="tarjeta">
        <p class="sobre-titulo">SELECCIÓN {{ seleccionados }}/2</p>
        <h2>Elige a los profesionales</h2>
        <div class="rejilla-formularios">
          <label class="campo">Primer trabajador
            <select name="trabajadorA" [ngModel]="trabajadorAId" (ngModelChange)="seleccionar('A', $event)">
              <option value="">Selecciona un profesional</option>
              @for (trabajador of trabajadores; track trabajador.id) {
                <option [value]="trabajador.id" [disabled]="trabajador.id === trabajadorBId">{{ trabajador.nombre_completo }} · {{ trabajador.zona }}</option>
              }
            </select>
          </label>
          <label class="campo">Segundo trabajador
            <select name="trabajadorB" [ngModel]="trabajadorBId" (ngModelChange)="seleccionar('B', $event)">
              <option value="">Selecciona un profesional</option>
              @for (trabajador of trabajadores; track trabajador.id) {
                <option [value]="trabajador.id" [disabled]="trabajador.id === trabajadorAId">{{ trabajador.nombre_completo }} · {{ trabajador.zona }}</option>
              }
            </select>
          </label>
        </div>
        <p class="ayuda">Solo aparecen profesionales con cuenta activa, verificación aprobada y disponibilidad vigente.</p>
      </section>

      @if (trabajadorA && trabajadorB) {
        <section class="tarjeta" aria-labelledby="titulo-comparacion">
          <div class="titulo-seccion">
            <div><p class="sobre-titulo">COMPARACIÓN LADO A LADO</p><h2 id="titulo-comparacion">Características principales</h2></div>
            <button type="button" class="btn-comparador-accion" (click)="limpiar()">Cambiar selección</button>
          </div>
          <div class="tabla-contenedor">
            <table class="tabla-comparacion">
              <caption>Comparación de {{ trabajadorA.nombre_completo }} y {{ trabajadorB.nombre_completo }}</caption>
              <thead><tr><th scope="col">Característica</th><th scope="col">{{ trabajadorA.nombre_completo }}</th><th scope="col">{{ trabajadorB.nombre_completo }}</th></tr></thead>
              <tbody>
                <tr><th scope="row">Verificación</th><td><span class="estado-aprobado">✓ Identidad aprobada</span></td><td><span class="estado-aprobado">✓ Identidad aprobada</span></td></tr>
                <tr><th scope="row">Disponibilidad</th><td>{{ trabajadorA.disponible ? 'Disponible' : 'No disponible' }}</td><td>{{ trabajadorB.disponible ? 'Disponible' : 'No disponible' }}</td></tr>
                <tr><th scope="row">Zona base</th><td>{{ trabajadorA.zona || 'Sin zona registrada' }}</td><td>{{ trabajadorB.zona || 'Sin zona registrada' }}</td></tr>
                <tr><th scope="row">Especialidades</th><td>{{ etiquetas(trabajadorA) }}</td><td>{{ etiquetas(trabajadorB) }}</td></tr>
                <tr><th scope="row">Descripción profesional</th><td>{{ trabajadorA.descripcion?.trim() || 'Sin descripción disponible' }}</td><td>{{ trabajadorB.descripcion?.trim() || 'Sin descripción disponible' }}</td></tr>
                <tr><th scope="row">Calificación promedio</th><td><span class="estrellas-calificacion" [attr.aria-label]="promedio(trabajadorA)">{{ estrellas(trabajadorA) }}</span> <span class="texto-promedio">{{ promedio(trabajadorA) }}</span></td><td><span class="estrellas-calificacion" [attr.aria-label]="promedio(trabajadorB)">{{ estrellas(trabajadorB) }}</span> <span class="texto-promedio">{{ promedio(trabajadorB) }}</span></td></tr>
                <tr><th scope="row">Cantidad de calificaciones</th><td>{{ trabajadorA.reputacion_total }}</td><td>{{ trabajadorB.reputacion_total }}</td></tr>
                <tr><th scope="row">Servicios finalizados</th><td>{{ trabajadorA.servicios_finalizados }}</td><td>{{ trabajadorB.servicios_finalizados }}</td></tr>
                <tr><th scope="row">Reclamos registrados</th><td>{{ trabajadorA.reclamos_totales }}</td><td>{{ trabajadorB.reclamos_totales }}</td></tr>
                <tr><th scope="row">Reclamos concluidos</th><td>{{ trabajadorA.reclamos_resueltos }}</td><td>{{ trabajadorB.reclamos_resueltos }}</td></tr>
              </tbody>
              <tfoot><tr><th scope="row">Solicitar cotización</th>
                <td><button class="btn-elegir-trabajador" type="button" (click)="solicitar(trabajadorA)">Solicitar a {{ trabajadorA.nombre_completo }}</button></td>
                <td><button class="btn-elegir-trabajador" type="button" (click)="solicitar(trabajadorB)">Solicitar a {{ trabajadorB.nombre_completo }}</button></td>
              </tr></tfoot>
            </table>
          </div>
          <p class="ayuda">Las calificaciones incluyen valoraciones vigentes de servicios finalizados. Los reclamos muestran los casos registrados y cuántos concluyeron (resueltos o rechazados); un reclamo por sí solo no determina responsabilidad. Si no hay historial, los conteos aparecen en cero.</p>
        </section>
      } @else {
        <section class="tarjeta vacio" aria-live="polite">Selecciona dos trabajadores distintos para ver la comparación.</section>
      }
    }
  `,
  styles: [`
    :host .btn-comparador-accion {
      display: inline-flex; align-items: center; justify-content: center; min-height: 44px;
      padding: .72rem 1.15rem; border: 2px solid #d94816; border-radius: 11px;
      background: #d94816; color: #fff; font: inherit; font-weight: 750; cursor: pointer;
      box-shadow: 0 4px 12px rgba(146, 42, 12, .22); transition: background .18s ease, transform .18s ease, box-shadow .18s ease;
    }
    :host .btn-comparador-accion:hover { background: #ad3510; border-color: #ad3510; transform: translateY(-1px); box-shadow: 0 6px 16px rgba(146, 42, 12, .3); }
    :host .btn-comparador-accion:focus-visible { outline: 3px solid #ffb27c; outline-offset: 3px; }
    :host .btn-comparador-accion:disabled { opacity: .58; cursor: not-allowed; transform: none; box-shadow: none; }
    :host .tabla-comparacion { border-collapse: separate; border-spacing: 0; border: 1px solid #ead5c2; border-radius: 16px; overflow: hidden; }
    :host .tabla-comparacion caption { padding: .8rem; color: #754329; font-weight: 700; font-size: .95rem; }
    :host #titulo-comparacion { font-family: Georgia, 'Times New Roman', serif; font-size: clamp(1.55rem, 3vw, 2rem); letter-spacing: -.025em; }
    :host .tabla-comparacion thead th { padding: 1.1rem .9rem; color: #fff; background: #773b24; font-size: 1rem; font-weight: 800; }
    :host .tabla-comparacion thead th:not(:first-child) { font-size: 1.08rem; letter-spacing: .015em; }
    :host .tabla-comparacion td { min-width: 190px; vertical-align: top; }
    :host .tabla-comparacion tbody td { line-height: 1.6; }
    :host .texto-promedio { color: #70452f; font-size: .92rem; font-weight: 700; }
    :host .tabla-comparacion tbody tr:nth-child(even) { background: #fff8f0; }
    :host .tabla-comparacion tbody th { min-width: 185px; }
    :host .estado-aprobado { color: #236b39; font-weight: 750; }
    :host .estrellas-calificacion { color: #b85b00; font-size: 1.2rem; letter-spacing: .08em; white-space: nowrap; }
    :host .tabla-comparacion tfoot th, :host .tabla-comparacion tfoot td { padding: 1rem; background: #fff0e3; border-top: 2px solid #edc3a3; }
    :host .btn-elegir-trabajador { width: 100%; min-height: 46px; padding: .75rem 1rem; border: 0; border-radius: 11px; background: #d94816; color: #fff; font: inherit; font-weight: 800; cursor: pointer; box-shadow: 0 4px 12px rgba(146,42,12,.2); transition: background .18s ease, transform .18s ease; }
    :host .btn-elegir-trabajador:hover { background: #ad3510; transform: translateY(-1px); }
    :host .btn-elegir-trabajador:focus-visible { outline: 3px solid #ffb27c; outline-offset: 3px; }
    @media (max-width: 640px) { :host .tabla-comparacion td, :host .tabla-comparacion thead th { min-width: 155px; } }
  `],
})
export class ComparadorTrabajadores extends Pantalla implements OnInit {
  private readonly router = inject(Router);
  trabajadores: Trabajador[] = [];
  trabajadorAId = '';
  trabajadorBId = '';

  ngOnInit() { void this.realizar(() => this.cargar(), ''); }

  async cargar() {
    const lista = await this.api.get<Trabajador[]>('/panel/trabajadores');
    this.trabajadores = Array.isArray(lista) ? lista : [];
    if (!this.trabajadores.some(t => t.id === this.trabajadorAId)) this.trabajadorAId = '';
    if (!this.trabajadores.some(t => t.id === this.trabajadorBId)) this.trabajadorBId = '';
  }

  get trabajadorA() { return this.trabajadores.find(t => t.id === this.trabajadorAId); }
  get trabajadorB() { return this.trabajadores.find(t => t.id === this.trabajadorBId); }
  get seleccionados() { return Number(!!this.trabajadorAId) + Number(!!this.trabajadorBId); }

  seleccionar(lado: 'A' | 'B', id: string) {
    if (id && id === (lado === 'A' ? this.trabajadorBId : this.trabajadorAId)) return;
    if (lado === 'A') this.trabajadorAId = id;
    else this.trabajadorBId = id;
  }

  limpiar() { this.trabajadorAId = ''; this.trabajadorBId = ''; }

  etiquetas(trabajador: Trabajador) {
    return trabajador.especialidades?.length ? trabajador.especialidades.join(' · ') : 'Sin especialidades registradas';
  }

  promedio(trabajador: Trabajador) {
    return trabajador.reputacion_promedio == null ? 'Sin calificaciones' : `${trabajador.reputacion_promedio.toFixed(2)} de 5 estrellas`;
  }

  estrellas(trabajador: Trabajador) {
    if (trabajador.reputacion_promedio == null) return '☆☆☆☆☆';
    const llenas = Math.round(trabajador.reputacion_promedio);
    return '★'.repeat(llenas) + '☆'.repeat(5 - llenas);
  }

  solicitar(trabajador: Trabajador) {
    void this.router.navigate(['/solicitudes'], { queryParams: { trabajador: trabajador.id } });
  }
}
