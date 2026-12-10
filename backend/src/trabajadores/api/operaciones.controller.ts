import { Post, Delete, Controller, Req, UseGuards, Put, Body, Get } from '@nestjs/common';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { resultado, exigirRol, booleano, entero } from '../../shared/api/validacion';
import { OperacionesTrabajadoresService } from '../services/operaciones.service';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiBearerAuth,
} from '@nestjs/swagger';

@Controller('trabajadores/me')
@ApiTags('Trabajadores')
@ApiBearerAuth()
@UseGuards(AuthGuard)
export class OperacionesTrabajadoresController {
  constructor(private readonly operaciones: OperacionesTrabajadoresService) {}

  @Put('disponibilidad')
  @ApiOperation({
  summary: 'Cambiar disponibilidad',
  description: 'Activa o desactiva la disponibilidad del trabajador para recibir servicios.',
})
@ApiBody({
  schema: {
    type: 'object',
    required: ['disponible'],
    properties: {
      disponible: {
        type: 'boolean',
        example: true,
      },
    },
  },
})
@ApiResponse({
  status: 200,
  description: 'Disponibilidad modificada.',
  schema: {
    example: {
      usuario_id: '123',
      disponible: true,
    },
  },
})
@ApiResponse({ status: 400, description: 'El valor disponible debe ser booleano.' })
@ApiResponse({ status: 401, description: 'No autenticado.' })
@ApiResponse({ status: 403, description: 'Debe tener activo el rol trabajador.' })
@ApiResponse({ status: 409, description: 'No se puede activar la disponibilidad por el estado de verificación, una pausa o una suspensión.' })
  cambiarDisponibilidad(
    @Req() solicitud: SolicitudAutenticada,
    @Body() cuerpo: Record<string, unknown> | undefined,
  ) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    return resultado(this.operaciones.cambiarDisponibilidad(
      solicitud.user.sub,
      booleano(cuerpo?.disponible),
    ));
  }

  @Delete('perfil')
  @ApiOperation({
  summary: 'Retirar perfil profesional',
  description: 'Desactiva la disponibilidad del perfil profesional si no existen servicios abiertos.',
})
@ApiResponse({
  status: 200,
  description: 'Perfil retirado de la disponibilidad.',
  schema: {
    example: {
      usuario_id: '123',
      disponible: false,
    },
  },
})
@ApiResponse({ status: 401, description: 'No autenticado.' })
@ApiResponse({ status: 403, description: 'Debe tener activo el rol trabajador.' })
@ApiResponse({ status: 409, description: 'Existen servicios abiertos o no se puede retirar el perfil.' })
  retirarPerfil(
    @Req() solicitud: SolicitudAutenticada,
  ) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    return resultado(this.operaciones.retirarPerfil(solicitud.user.sub));
  }

  @Get('buscar')
  @ApiOperation({
  summary: 'Buscar otros trabajadores disponibles',
  description: 'Consulta trabajadores aprobados, disponibles y sin pausas ni suspensiones vigentes. Excluye al usuario que realiza la consulta.',
})
@ApiResponse({
  status: 200,
  description: 'Lista de trabajadores disponibles. Máximo 100 resultados.',
  schema: {
    example: [
      {
        usuario_id: '125',
        zona_base_id: '5',
        descripcion: 'Instalaciones eléctricas.',
        nombre_completo: 'Pedro López',
      },
    ],
  },
})
@ApiResponse({ status: 401, description: 'No autenticado.' })
  buscar(
    @Req() solicitud: SolicitudAutenticada,
  ) {
    return this.operaciones.buscar(
      solicitud.user.sub,
    );
  }

  @Post('pausas')
  @ApiOperation({
  summary: 'Pausar disponibilidad',
  description: 'Registra una pausa de disponibilidad entre 1 y 30 días y desactiva la disponibilidad del trabajador.',
})
@ApiBody({
  schema: {
    type: 'object',
    required: ['dias'],
    properties: {
      dias: {
        type: 'integer',
        minimum: 1,
        maximum: 30,
        example: 7,
      },
    },
  },
})
@ApiResponse({
  status: 201,
  description: 'Pausa registrada.',
  schema: {
    example: {
      id: '10',
      reactivacion_prevista_en: '2026-12-15T12:00:00.000Z',
      fecha_limite_reactivacion: '2027-02-01T12:00:00.000Z',
    },
  },
})
@ApiResponse({ status: 400, description: 'Cantidad de días inválida.' })
@ApiResponse({ status: 401, description: 'No autenticado.' })
@ApiResponse({ status: 403, description: 'Debe tener activo el rol trabajador.' })
@ApiResponse({ status: 409, description: 'No existe el perfil o ya hay una pausa activa.' })
  pausar(@Req() solicitud: SolicitudAutenticada, @Body() cuerpo: Record<string, unknown> | undefined) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    return resultado(this.operaciones.pausar(solicitud.user.sub, entero(1, 30)(cuerpo?.dias)));
  }

  @Put('pausas/reactivacion')
  @ApiOperation({
  summary: 'Reactivar disponibilidad después de una pausa',
  description: 'Registra la reactivación de una pausa vigente y dentro de su fecha límite.',
})
@ApiResponse({
  status: 200,
  description: 'Pausa reactivada.',
  schema: {
    example: {
      id: '10',
      reactivada_en: '2026-12-08T12:00:00.000Z',
    },
  },
})
@ApiResponse({ status: 401, description: 'No autenticado.' })
@ApiResponse({ status: 403, description: 'Debe tener activo el rol trabajador.' })
@ApiResponse({ status: 409, description: 'No existe una pausa que pueda reactivarse.' })
  reactivar(@Req() solicitud: SolicitudAutenticada) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    return resultado(this.operaciones.reactivar(solicitud.user.sub));
  }
}
