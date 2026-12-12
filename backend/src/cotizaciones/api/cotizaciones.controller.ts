import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { ConsultarCotizacionesService } from '../services/consultar.service';

@ApiTags('Cotizaciones')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Falta el token de acceso o ya venció.' })
@Controller('cotizaciones')
@UseGuards(AuthGuard)
export class CotizacionesController {
  constructor(private readonly consulta: ConsultarCotizacionesService) {}

  @Get('me')
  @ApiOperation({
    summary: 'Listar mis cotizaciones',
    description:
      'Devuelve las 100 cotizaciones más recientes en las que participa el usuario: las que envió como ' +
      'trabajador y las que recibieron sus solicitudes como cliente. Los importes viajan como texto para no perder decimales.',
  })
  @ApiOkResponse({
    description: 'Lista de cotizaciones, de la más reciente a la más antigua.',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '5' },
          solicitud_id: { type: 'string', example: '12' },
          trabajador_id: { type: 'string', example: '3' },
          monto_estimado_total: { type: 'string', example: '165.00' },
          moneda: { type: 'string', example: 'BOB' },
          estado: { type: 'string', enum: ['enviada', 'seleccionada', 'rechazada', 'retirada', 'expirada'] },
        },
      },
    },
  })
  listar(@Req() solicitud: SolicitudAutenticada) {
    return this.consulta.listar(solicitud.user.sub);
  }
}
