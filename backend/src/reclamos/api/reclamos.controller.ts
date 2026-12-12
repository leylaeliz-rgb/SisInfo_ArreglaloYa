import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { ConsultarReclamosService } from '../services/consultar.service';

@ApiTags('Reclamos')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Falta el token de acceso o ya venció.' })
@Controller('reclamos')
@UseGuards(AuthGuard)
export class ReclamosController {
  constructor(private readonly consulta: ConsultarReclamosService) {}

  @Get('me')
  @ApiOperation({
    summary: 'Listar mis reclamos',
    description:
      'Devuelve los 100 reclamos más recientes. Con el rol activo **trabajador** lista los reclamos presentados ' +
      'sobre sus servicios; con cualquier otro rol lista los que el usuario presentó como cliente. ' +
      'Administración consulta todos los reclamos con GET /panel/reclamos.',
  })
  @ApiOkResponse({
    description: 'Lista de reclamos, del más reciente al más antiguo.',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '4' },
          servicio_id: { type: 'string', example: '9' },
          descripcion: { type: 'string', example: 'La fuga volvió a aparecer a los dos días.' },
          tipo: { type: 'string', enum: ['tecnico', 'financiero', 'otro'] },
          estado: { type: 'string', enum: ['pendiente', 'en_revision', 'resuelto', 'rechazado'] },
          presentado_en: { type: 'string', format: 'date-time' },
          resultado: { type: 'string', nullable: true, example: null },
        },
      },
    },
  })
  listar(@Req() solicitud: SolicitudAutenticada) {
    return this.consulta.listar(solicitud.user.sub, solicitud.user.rolActivo);
  }
}
