import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { ConsultarVerificacionesService } from '../services/consultar.service';
import { ApiBearerAuth, ApiTags, ApiOperation, ApiOkResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';

@ApiTags('Verificaciones')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token ausente, inválido o vencido.' })
@Controller('verificaciones')
@UseGuards(AuthGuard)
export class VerificacionesController {
  constructor(private readonly consulta: ConsultarVerificacionesService) {}

  @Get('me')
  @ApiOperation({ summary: 'Consultar las verificaciones del usuario autenticado' })
  @ApiOkResponse({ description: 'Expedientes y criterios de verificación de la cuenta.' })
  listar(@Req() solicitud: SolicitudAutenticada) {
    return this.consulta.listar(solicitud.user.sub);
  }
}
