import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { ConsultarCalificacionesService } from '../services/consultar.service';

@ApiTags('Calificaciones')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Se requiere una sesión válida con token Bearer.' })
@Controller('calificaciones')
@UseGuards(AuthGuard)
export class CalificacionesController {
  constructor(private readonly consulta: ConsultarCalificacionesService) {}

  @Get('me')
  @ApiOperation({
    summary: 'Consultar mis calificaciones',
    description:
      'Con sesión activa. Incluye las calificaciones vigentes emitidas como cliente o recibidas como trabajador, hasta 100, desde la más reciente.',
  })
  @ApiOkResponse({
    description: 'Calificaciones vinculadas a la cuenta.',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '7' },
          servicio_id: { type: 'string', example: '12' },
          estrellas: { type: 'integer', example: 5, minimum: 1, maximum: 5 },
          comentario: {
            type: 'string',
            example: 'Terminó el trabajo en el horario acordado.',
            nullable: true,
          },
          actualizada_en: { type: 'string', example: '2026-12-08T14:30:00.000Z', format: 'date-time' },
        },
        required: ['id', 'servicio_id', 'estrellas', 'comentario', 'actualizada_en'],
      },
    },
  })
  listar(@Req() solicitud: SolicitudAutenticada) {
    return this.consulta.listar(solicitud.user.sub);
  }
}
