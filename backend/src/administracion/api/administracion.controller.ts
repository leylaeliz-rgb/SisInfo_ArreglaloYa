import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { exigirRol } from '../../shared/api/validacion';
import { ConsultarAdministracionService } from '../services/consultar.service';

@ApiTags('Administración')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Se requiere una sesión válida con token Bearer.' })
@ApiForbiddenResponse({ description: 'El rol activo no permite esta operación.' })
@Controller('administracion')
@UseGuards(AuthGuard)
export class AdministracionController {
  constructor(private readonly consulta: ConsultarAdministracionService) {}

  @Get('suspensiones')
  @ApiOperation({
    summary: 'Consultar suspensiones',
    description: 'Administración. Devuelve hasta 100 suspensiones, desde el registro más reciente.',
  })
  @ApiOkResponse({
    description: 'Listado de suspensiones.',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '8' },
          trabajador_id: { type: 'string', example: '12' },
          motivo: { type: 'string', example: 'Incumplimiento del horario acordado.' },
          estado: { type: 'string', example: 'programada' },
          inicia_en: { type: 'string', example: '2026-12-08T14:30:00.000Z', format: 'date-time' },
          termina_en: { type: 'string', example: '2027-02-17T04:00:00.000Z', format: 'date-time' },
        },
        required: ['id', 'trabajador_id', 'motivo', 'estado', 'inicia_en', 'termina_en'],
      },
    },
  })
  listar(@Req() solicitud: SolicitudAutenticada) {
    exigirRol(solicitud.user.rolActivo, 'administrador');
    return this.consulta.listar();
  }
}
