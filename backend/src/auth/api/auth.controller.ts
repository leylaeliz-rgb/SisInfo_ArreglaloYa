import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, HttpCode, Patch, Post, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { TelefonoDuplicado } from '../../usuarios/core/cuenta';
import { CredencialesInvalidas, PasswordActualIncorrecta, RolNoAsignado } from '../core/seguridad';
import { AuthService } from '../services/auth.service';
import { AuthGuard } from './auth.guard';
import type { SolicitudAutenticada } from './auth.guard';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiBearerAuth,
} from '@nestjs/swagger';

@Controller('auth')
@ApiTags('Autenticación')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @ApiOperation({
  summary: 'Registrar un nuevo usuario',
  description: 'Crea una cuenta nueva en la plataforma Arréglalo Ya.',
})
@ApiBody({
  description: 'Datos necesarios para registrar una cuenta.',
  schema: {
    type: 'object',
    required: ['nombreCompleto', 'telefono', 'password'],
    properties: {
      nombreCompleto: {
        type: 'string',
        example: 'Juan Pérez',
        description: 'Nombre completo del usuario. Máximo 150 caracteres.',
      },
      telefono: {
        type: 'string',
        example: '70712345',
        description: 'Número telefónico válido.',
      },
      password: {
        type: 'string',
        example: 'MiClave123',
        description: 'Contraseña de mínimo 8 caracteres.',
      },
      rol: {
        type: 'string',
        enum: ['cliente', 'trabajador'],
        example: 'cliente',
        description: 'Rol inicial. Si se omite, se asigna cliente.',
      },
    },
  },
})
@ApiResponse({
  status: 201,
  description: 'Usuario registrado correctamente.',
  schema: {
    example: {
      id: 'uuid-del-usuario',
      roles: ['cliente'],
    },
  },
})
@ApiResponse({ status: 400, description: 'Datos de registro inválidos.' })
@ApiResponse({ status: 409, description: 'El teléfono ya está registrado.' })


  async registrar(@Body() cuerpo: Record<string, unknown> | undefined) {
    const { telefono, password } = this.credenciales(cuerpo);
    const nombre = cuerpo?.nombreCompleto;
    const rol = cuerpo?.rol ?? 'cliente';
    if (typeof nombre !== 'string' || !nombre.trim() || nombre.trim().length > 150 ||
        password.length < 8 || (rol !== 'cliente' && rol !== 'trabajador')) {
      throw new BadRequestException('Revisa el nombre, la contraseña y el rol de registro.');
    }

    try {
      return await this.auth.registrar(nombre.trim(), telefono, password, rol);
    } catch (error) {
      if (error instanceof TelefonoDuplicado) throw new ConflictException('El teléfono ya está registrado.');
      throw error;
    }
  }

  @Post('login')
  @HttpCode(200)
  @ApiOperation({
  summary: 'Iniciar sesión',
  description: 'Autentica al usuario mediante su teléfono y contraseña.',
})
@ApiBody({
  schema: {
    type: 'object',
    required: ['telefono', 'password'],
    properties: {
      telefono: {
        type: 'string',
        example: '70712345',
      },
      password: {
        type: 'string',
        example: 'MiClave123',
      },
    },
  },
})
@ApiResponse({
  status: 200,
  description: 'Autenticación exitosa.',
  schema: {
    example: {
      accessToken: 'jwt-token',
      rolActivo: 'cliente',
      expiresIn: 900,
    },
  },
})
@ApiResponse({ status: 400, description: 'Teléfono o contraseña con formato inválido.' })
@ApiResponse({ status: 401, description: 'Credenciales incorrectas.' })
  async login(@Body() cuerpo: Record<string, unknown> | undefined) {
    const { telefono, password } = this.credenciales(cuerpo);
    try {
      return await this.auth.login(telefono, password);
    } catch (error) {
      if (error instanceof CredencialesInvalidas) throw new UnauthorizedException('Credenciales inválidas.');
      throw error;
    }
  }

  @Post('reactivar')
  @HttpCode(200)
  @ApiOperation({
  summary: 'Reactivar cuenta',
  description: 'Reactiva una cuenta dada de baja voluntariamente e inicia sesión.',
})
@ApiBody({
  schema: {
    type: 'object',
    required: ['telefono', 'password'],
    properties: {
      telefono: { type: 'string', example: '70712345' },
      password: { type: 'string', example: 'MiClave123' },
    },
  },
})
@ApiResponse({ status: 200, description: 'Cuenta reactivada y sesión iniciada.' })
@ApiResponse({ status: 400, description: 'Datos inválidos.' })
@ApiResponse({ status: 401, description: 'Credenciales incorrectas o cuenta no reactivable.' })
  async reactivar(@Body() cuerpo: Record<string, unknown> | undefined) {
    const { telefono, password } = this.credenciales(cuerpo);
    try {
      return await this.auth.reactivar(telefono, password);
    } catch (error) {
      if (error instanceof CredencialesInvalidas) throw new UnauthorizedException('Credenciales inválidas.');
      throw error;
    }
  }

  @Patch('password')
  @UseGuards(AuthGuard)
  @HttpCode(204)
  @ApiBearerAuth()
@ApiOperation({
  summary: 'Cambiar contraseña',
  description: 'Permite al usuario modificar su contraseña actual.',
})
@ApiBody({
  schema: {
    type: 'object',
    required: ['passwordActual', 'passwordNueva'],
    properties: {
      passwordActual: { type: 'string', example: 'ClaveAnterior123' },
      passwordNueva: { type: 'string', example: 'ClaveNueva123' },
    },
  },
})
@ApiResponse({ status: 204, description: 'Contraseña modificada correctamente.' })
@ApiResponse({ status: 400, description: 'Contraseña actual incorrecta o nueva contraseña inválida.' })
@ApiResponse({ status: 401, description: 'No autenticado.' })
  async cambiarPassword(
    @Req() solicitud: SolicitudAutenticada,
    @Body() cuerpo: Record<string, unknown> | undefined,
  ) {
    const { passwordActual, passwordNueva } = cuerpo ?? {};
    if (typeof passwordActual !== 'string' || !passwordActual || passwordActual.length > 128 ||
        typeof passwordNueva !== 'string' || passwordNueva.length < 8 || passwordNueva.length > 128) {
      throw new BadRequestException('Revisa la contraseña actual y la nueva (mínimo 8 caracteres).');
    }
    if (passwordNueva === passwordActual) {
      throw new BadRequestException('La contraseña nueva debe ser distinta de la actual.');
    }
    try {
    await this.auth.cambiarPassword(solicitud.user.sub, passwordActual, passwordNueva);
    await this.auth.cerrarSesion(solicitud.user);
  } catch (error) {
    if (error instanceof PasswordActualIncorrecta) {
      throw new BadRequestException('La contraseña actual es incorrecta.');
    }
    throw error;
  }
  }

  @Patch('active-role')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
@ApiOperation({
  summary: 'Cambiar rol activo',
  description: 'Permite cambiar entre los roles que tiene asignados la cuenta.',
})
@ApiBody({
  schema: {
    type: 'object',
    required: ['rol'],
    properties: {
      rol: {
        type: 'string',
        enum: ['cliente', 'trabajador'],
        example: 'trabajador',
      },
    },
  },
})
@ApiResponse({
  status: 200,
  description: 'Rol activo cambiado correctamente.',
  schema: {
    example: {
      accessToken: 'nuevo-jwt-token',
      rolActivo: 'trabajador',
      expiresIn: 900,
    },
  },
})
@ApiResponse({ status: 400, description: 'No se indicó un rol válido.' })
@ApiResponse({ status: 401, description: 'No autenticado.' })
@ApiResponse({ status: 403, description: 'La cuenta no tiene asignado ese rol.' })
  cambiarRol(@Req() solicitud: SolicitudAutenticada, @Body('rol') rol: unknown) {
    if (typeof rol !== 'string') throw new BadRequestException('Indica el rol solicitado.');
    try {
      return this.auth.cambiarRol(solicitud.user, rol);
    } catch (error) {
      if (error instanceof RolNoAsignado) throw new ForbiddenException('La cuenta no tiene ese rol.');
      throw error;
    }
  }

  @Post('logout')
  @UseGuards(AuthGuard)
  @HttpCode(204)
  @ApiBearerAuth()
@ApiOperation({
  summary: 'Cerrar sesión',
  description: 'Revoca la sesión actual del usuario.',
})
@ApiResponse({ status: 204, description: 'Sesión cerrada correctamente.' })
@ApiResponse({ status: 401, description: 'No autenticado o sesión inválida.' })
  async cerrarSesion(@Req() solicitud: SolicitudAutenticada) {
    await this.auth.cerrarSesion(solicitud.user);
  }

  private credenciales(cuerpo: Record<string, unknown> | undefined) {
  const { telefono, password } = cuerpo ?? {};
  if (typeof telefono !== 'string' || !/^\+?[0-9]{7,19}$/.test(telefono.trim()) ||
      typeof password !== 'string' || !password || password.length > 128) {
    throw new BadRequestException('Revisa el teléfono y la contraseña.');
  }
  const limpio = telefono.trim();
  const normalizado = /^\+591[67][0-9]{7}$/.test(limpio) ? limpio.slice(4) : limpio;
  return { telefono: normalizado, password };
}
}
