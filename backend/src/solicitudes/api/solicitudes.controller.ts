import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { ConsultarSolicitudesService } from '../services/consultar.service';
import { ApiBearerAuth, ApiTags, ApiOperation, ApiOkResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';

@ApiTags('Solicitudes')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token ausente, inválido o vencido.' })
@Controller('solicitudes')
@UseGuards(AuthGuard)
export class SolicitudesController {
  constructor(private readonly consulta: ConsultarSolicitudesService) {}

  @Get('me')
  @ApiOperation({ summary: 'Listar las solicitudes del usuario autenticado' })
  @ApiOkResponse({ description: 'Solicitudes asociadas a la cuenta autenticada.' })
  listar(@Req() solicitud: SolicitudAutenticada) {
    return this.consulta.listar(solicitud.user.sub);
  }
  @Get('me/categorias-preferidas')
  @ApiOperation({ summary: 'Obtener las tres categorías más utilizadas por el cliente autenticado' })
  @ApiOkResponse({ description: 'Top 3 de categorías con su cantidad de solicitudes.' })
  obtenerCategoriasPreferidas(@Req() solicitud: SolicitudAutenticada) {
    return this.consulta.obtenerCategoriasPreferidas(solicitud.user.sub);
  }
}
