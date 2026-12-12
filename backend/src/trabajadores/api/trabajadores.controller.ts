import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Put,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { GuardarPerfilTrabajadorDto } from './dto/guardar-perfil-trabajador.dto';
import { TrabajadoresService } from '../services/trabajadores.service';

import { PerfilTrabajadorNoEncontrado, ZonaBaseNoEncontrada } from '../core/perfil-trabajador';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiBearerAuth,
} from '@nestjs/swagger';

type SolicitudAutenticada = {
  user?: { sub: string; roles: string[] };
};

import { AuthGuard } from '../../auth/api/auth.guard';

@Controller('trabajadores/me')
@ApiTags('Trabajadores')
@ApiBearerAuth()
@UseGuards(AuthGuard)
export class TrabajadoresController {
  constructor(private readonly trabajadores: TrabajadoresService) {}

  @Get()
  @ApiOperation({
  summary: 'Consultar perfil de trabajador',
  description: 'Obtiene el perfil profesional del usuario autenticado.',
})
@ApiResponse({
  status: 200,
  description: 'Perfil de trabajador encontrado.',
  schema: {
    example: {
      usuarioId: '123',
      zonaBaseId: '5',
      descripcion: 'Servicios de electricidad y mantenimiento.',
      estadoVerificacion: 'aprobado',
      disponible: true,
      actualizadoEn: '2026-12-08T12:00:00.000Z',
    },
  },
})
@ApiResponse({ status: 401, description: 'No autenticado.' })
@ApiResponse({ status: 403, description: 'La cuenta no tiene el rol trabajador.' })
@ApiResponse({ status: 404, description: 'El perfil de trabajador no existe.' })
  consultarPerfil(@Req() solicitud: SolicitudAutenticada) {
    return this.responder(this.trabajadores.consultarPerfil(this.obtenerUsuarioId(solicitud)));
  }

  @Put('perfil')
  @ApiOperation({
  summary: 'Registrar o actualizar perfil profesional',
  description: 'Guarda la zona base y descripción del perfil del trabajador.',
})
@ApiBody({
  schema: {
    type: 'object',
    required: ['zonaBaseId'],
    properties: {
      zonaBaseId: {
        type: 'string',
        example: '5',
        description: 'Identificador positivo de la zona base.',
      },
      descripcion: {
        type: 'string',
        nullable: true,
        example: 'Especialista en instalaciones eléctricas.',
      },
    },
  },
})
@ApiResponse({
  status: 200,
  description: 'Perfil guardado y devuelto actualizado.',
  schema: {
    example: {
      usuarioId: '123',
      zonaBaseId: '5',
      descripcion: 'Especialista en instalaciones eléctricas.',
      estadoVerificacion: 'pendiente',
      disponible: false,
      actualizadoEn: '2026-12-08T12:00:00.000Z',
    },
  },
})
@ApiResponse({ status: 400, description: 'Datos inválidos o zona base inexistente.' })
@ApiResponse({ status: 401, description: 'No autenticado.' })
@ApiResponse({ status: 403, description: 'Se requiere el rol trabajador.' })
  guardarPerfil(@Req() solicitud: SolicitudAutenticada, @Body() cuerpo: unknown) {
    const usuarioId = this.obtenerUsuarioId(solicitud);
    return this.responder(this.trabajadores.guardarPerfil(
      usuarioId,
      GuardarPerfilTrabajadorDto.validar(cuerpo),
    ));
  }

  private async responder<T>(operacion: Promise<T>): Promise<T> {
    try {
      return await operacion;
    } catch (error) {
      if (error instanceof PerfilTrabajadorNoEncontrado) {
        throw new NotFoundException(error.message);
      }
      if (error instanceof ZonaBaseNoEncontrada) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  // El guard de autenticación del proyecto debe asignar user desde el JWT validado.
  private obtenerUsuarioId({ user }: SolicitudAutenticada): string {
    if (!user || typeof user.sub !== 'string' || !/^[1-9][0-9]{0,18}$/.test(user.sub)) {
      throw new UnauthorizedException();
    }

    if (!Array.isArray(user.roles) || !user.roles.includes('trabajador')) {
      throw new ForbiddenException('Se requiere el rol trabajador.');
    }

    return user.sub;
  }
}
