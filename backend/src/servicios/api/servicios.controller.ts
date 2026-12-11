import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { ConsultarServiciosService } from '../services/consultar.service';
import { ApiBearerAuth, ApiTags, ApiOperation, ApiOkResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';

@ApiTags('Servicios')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token ausente, inválido o vencido.' })
@Controller('servicios')
@UseGuards(AuthGuard)
export class ServiciosController {
  constructor(private readonly consulta: ConsultarServiciosService) {}

  @Get('me')
  @ApiOperation({ summary: 'Listar los servicios del usuario autenticado' })
  @ApiOkResponse({ description: 'Servicios asociados al usuario de la sesión.' })
  listar(@Req() solicitud: SolicitudAutenticada) {
    return this.consulta.listar(solicitud.user.sub);
  }
}
