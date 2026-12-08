import { Post, Delete, Controller, Req, UseGuards, Patch, Body, Get, ConflictException, Ip } from '@nestjs/common';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { resultado, texto } from '../../shared/api/validacion';
import { ServiciosAbiertos } from '../core/operaciones.repository';
import { OperacionesUsuariosService } from '../services/operaciones.service';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiBearerAuth,
} from '@nestjs/swagger';

@Controller('usuarios/me')
@ApiTags('Usuarios')
@ApiBearerAuth()
@UseGuards(AuthGuard)
export class OperacionesUsuariosController {
  constructor(private readonly operaciones: OperacionesUsuariosService) {}

  @Patch()
  @ApiOperation({
  summary: 'Actualizar perfil',
  description: 'Modifica el nombre completo del usuario autenticado.',
})
@ApiBody({
  schema: {
    type: 'object',
    required: ['nombreCompleto'],
    properties: {
      nombreCompleto: {
        type: 'string',
        example: 'Juan Pérez',
        maxLength: 150,
        description: 'Nombre completo, entre 1 y 150 caracteres.',
      },
    },
  },
})
@ApiResponse({
  status: 200,
  description: 'Perfil actualizado.',
  schema: {
    example: {
      id: '123',
      nombreCompleto: 'Juan Pérez',
      telefono: '70712345',
    },
  },
})
@ApiResponse({ status: 400, description: 'Nombre inválido o vacío.' })
@ApiResponse({ status: 401, description: 'No autenticado.' })
@ApiResponse({ status: 409, description: 'No fue posible actualizar la cuenta.' })


  actualizarPerfil(
    @Req() solicitud: SolicitudAutenticada,
    @Body() cuerpo: Record<string, unknown> | undefined,
  ) {
    return resultado(this.operaciones.actualizarPerfil(
      solicitud.user.sub,
      texto(150)(cuerpo?.nombreCompleto),
    ));
  }

  @Delete()
  @ApiOperation({
  summary: 'Desactivar cuenta',
  description: 'Desactiva la cuenta del usuario y deshabilita su disponibilidad como trabajador.',
})
@ApiResponse({
  status: 200,
  description: 'Cuenta desactivada.',
  schema: {
    example: {
      id: '123',
      estado_cuenta: 'inactiva',
    },
  },
})
@ApiResponse({ status: 401, description: 'No autenticado.' })
@ApiResponse({
  status: 409,
  description: 'No se puede desactivar la cuenta mientras existan servicios abiertos.',
})
  async desactivar(
    @Req() solicitud: SolicitudAutenticada,
  ) {
    try {
      return await resultado(this.operaciones.desactivar(solicitud.user.sub));
    } catch (error) {
      if (error instanceof ServiciosAbiertos) {
        throw new ConflictException(
          'Tienes servicios abiertos. Finalízalos o cancélalos antes de desactivar tu cuenta.',
        );
      }
      throw error;
    }
  }

  @Post('inscripcion-trabajador')
  @ApiOperation({
  summary: 'Inscribirse como trabajador',
  description: 'Asigna también el rol trabajador a una cuenta activa.',
})
@ApiResponse({
  status: 201,
  description: 'Rol trabajador asignado.',
  schema: {
    example: {
      id: '123',
      roles: ['cliente', 'trabajador'],
    },
  },
})
@ApiResponse({ status: 401, description: 'No autenticado.' })
@ApiResponse({ status: 409, description: 'La operación no está disponible para la cuenta actual.' })
  inscribirseComoTrabajador(@Req() solicitud: SolicitudAutenticada) {
    return resultado(this.operaciones.inscribirseComoTrabajador(solicitud.user.sub));
  }

    @Post('terminos')
    @ApiOperation({
  summary: 'Aceptar términos y condiciones',
  description: 'Registra la aceptación de una versión de los términos, incluyendo la dirección IP de origen.',
})
@ApiBody({
  schema: {
    type: 'object',
    required: ['version'],
    properties: {
      version: {
        type: 'string',
        maxLength: 30,
        example: '1.0',
      },
    },
  },
})
@ApiResponse({
  status: 201,
  description: 'Aceptación registrada.',
  schema: {
    example: {
      version: '1.0',
      aceptadoEn: '2026-12-08T12:00:00.000Z',
    },
  },
})
@ApiResponse({ status: 400, description: 'Versión inválida o vacía.' })
@ApiResponse({ status: 401, description: 'No autenticado.' })
  aceptarTerminos(
    @Req() solicitud: SolicitudAutenticada,
    @Body() cuerpo: Record<string, unknown> | undefined,
    @Ip() ip: string,
  ) {
    return resultado(this.operaciones.aceptarTerminos(
      solicitud.user.sub,
      texto(30)(cuerpo?.version),
      ip || null,
    ));
  }

  @Get('terminos')
  @ApiOperation({
  summary: 'Consultar términos aceptados',
  description: 'Devuelve el historial de versiones de términos aceptadas por el usuario.',
})
@ApiResponse({
  status: 200,
  description: 'Historial de aceptaciones.',
  schema: {
    example: [
      {
        version: '1.0',
        aceptadoEn: '2026-12-08T12:00:00.000Z',
      },
    ],
  },
})
@ApiResponse({ status: 401, description: 'No autenticado.' })
  terminosAceptados(@Req() solicitud: SolicitudAutenticada) {
    return this.operaciones.terminosAceptados(solicitud.user.sub);
  }
}
