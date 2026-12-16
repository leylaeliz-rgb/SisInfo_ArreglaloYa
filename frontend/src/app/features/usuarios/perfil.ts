import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Cuenta, Rol } from '../../core/models/auth.models';
import { AuthService } from '../../core/services/auth.service';
import { CategoriaPreferida, ProyectoApi } from '../../core/services/proyecto-api.service';
import { UsuariosService } from '../../core/services/usuarios.service';
import { mensajeError } from '../../core/utils/errores';
import { HttpErrorResponse } from '@angular/common/http';

@Component({
  selector: 'app-perfil',
  imports: [FormsModule],
  template: `
    <header class="encabezado-pagina">
      <div>
        <p class="sobre-titulo">CUENTA Y SEGURIDAD</p>
        <h1>Mi perfil</h1>
        <p>Administra tus datos personales, roles activos y credenciales de acceso.</p>
      </div>
    </header>
    @if (cuenta(); as c) {
      <section class="tarjeta">
        <h2>Datos de la cuenta</h2>
        <p><b>Teléfono:</b> {{ c.telefono }}</p>

        <form (ngSubmit)="guardarNombre()">
          <label class="campo">Nombre completo
            <input name="nombre" [(ngModel)]="nombre" required maxlength="150" />
          </label>
          <button class="btn" type="submit">Guardar nombre</button>
        </form>
      </section>

      @if (c.roles.includes('cliente')) {
        <section class="tarjeta">
          <h2>Mis categorías preferidas</h2>
          <p>Las tres categorías en las que más solicitudes has realizado.</p>

          @if (cargandoCategorias()) {
            <p>Cargando categorías preferidas…</p>
          } @else if (categoriasPreferidas().length === 0) {
            <p>Aún no tienes solicitudes registradas para mostrar tus categorías preferidas.</p>
          } @else {
            <div class="fila" style="gap: 1rem; flex-wrap: wrap;">
              @for (cat of categoriasPreferidas(); track cat.categoria_id; let i = $index) {
                <div style="border: 1px solid #ddd; border-radius: 8px; padding: 0.75rem 1rem; min-width: 180px;">
                  <small>#{{ i + 1 }} más utilizada</small>
                  <p style="margin: 0.25rem 0;"><b>{{ cat.nombre }}</b></p>
                  <span>
                    {{ cat.cantidad_solicitudes }}
                    {{ cat.cantidad_solicitudes === 1 ? 'solicitud realizada' : 'solicitudes realizadas' }}
                  </span>
                </div>
              }
            </div>
          }
        </section>
      }

      <section class="tarjeta">
        <h2>Mis roles</h2>
        <button type="button" class="btn-sec" (click)="cargar()" [disabled]="cargando()">
          {{ cargando() ? 'Consultando roles…' : 'Actualizar perfil y roles' }}
        </button>
        <p>Elige con qué rol quieres usar la aplicación:</p>
        <div class="fila">
          @for (r of c.roles; track r) {
            <button class="btn-sec" [class.activo]="r === auth.rolActivo()" (click)="cambiarRol(r)">
              {{ r }}
            </button>
          }
        </div>

        @if (!c.roles.includes('trabajador')) {
          <p>¿Quieres ofrecer tus servicios?</p>
          <button class="btn-sec" (click)="hacerseTrabajador()">Inscribirme como trabajador</button>
        }
      </section>

      <section class="tarjeta">
        <h2>Zona de peligro</h2>
        <p>Al desactivar tu cuenta ya no podrás iniciar sesión.</p>
        <button class="btn-peligro" (click)="desactivar()">Desactivar mi cuenta</button>
      </section>
    }

    @if (mensaje()) { <p class="exito">{{ mensaje() }}</p> }
    @if (error()) { <p class="error">{{ error() }}</p> }
  `,
})
export class Perfil implements OnInit {
  auth = inject(AuthService);
  private usuarios = inject(UsuariosService);
  private api = inject(ProyectoApi);
  private router = inject(Router);

  cuenta = signal<Cuenta | null>(null);
  categoriasPreferidas = signal<CategoriaPreferida[]>([]);
  cargandoCategorias = signal(false);
  nombre = '';
  mensaje = signal('');
  error = signal('');
  cargando = signal(false);

  ngOnInit() {
    this.cargar();
  }

  cargar() {
    if (this.cargando()) return;
    this.cargando.set(true);
    this.error.set('');
    this.usuarios.consultar().subscribe({
      next: (c) => {
        this.cuenta.set(c);
        this.nombre = c.nombreCompleto;
        this.cargando.set(false);
        if (c.roles.includes('cliente')) {
          void this.cargarCategoriasPreferidas();
        }
      },
      error: (e) => {
        this.error.set(mensajeError(e));
        this.cargando.set(false);
      },
    });
  }

private async cargarCategoriasPreferidas() {
    this.cargandoCategorias.set(true);
    try {
      const data = await this.api.get<CategoriaPreferida[]>('/solicitudes/me/categorias-preferidas');
      this.categoriasPreferidas.set(data);
    } catch (e) {
      this.error.set(mensajeError(e as HttpErrorResponse));
    } finally {
      this.cargandoCategorias.set(false);
    }
  }

  guardarNombre() {
    this.limpiar();
    this.usuarios.actualizarPerfil(this.nombre.trim()).subscribe({
      next: () => {
        this.mensaje.set('Nombre actualizado.');
        this.cargar();
      },
      error: (e) => this.error.set(mensajeError(e)),
    });
  }

  cambiarRol(rol: Rol) {
    this.limpiar();
    this.auth.cambiarRol(rol).subscribe({
      next: () => this.mensaje.set(`Ahora usas la aplicación como ${rol}.`),
      error: (e) => this.error.set(mensajeError(e)),
    });
  }

  hacerseTrabajador() {
    this.limpiar();
    this.usuarios.inscribirseComoTrabajador().subscribe({
      next: () => {
        this.mensaje.set('Ya eres trabajador. Puedes cambiar a ese rol arriba.');
        this.cargar();
      },
      error: (e) => this.error.set(mensajeError(e)),
    });
  }

  desactivar() {
    if (!confirm('¿Seguro que quieres desactivar tu cuenta?')) return;
    this.limpiar();
    this.usuarios.desactivar().subscribe({
      next: () => {
        this.auth.limpiarSesion();
        this.router.navigate(['/login']);
      },
      error: (e) => this.error.set(mensajeError(e)),
    });
  }

  private limpiar() {
    this.mensaje.set('');
    this.error.set('');
  }
}