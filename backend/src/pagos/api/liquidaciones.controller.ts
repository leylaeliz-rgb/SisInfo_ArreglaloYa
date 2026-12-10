import {
  Body, Controller, ForbiddenException, Get, NotFoundException, Param, Put, Query, Req, UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { exigirRol, id as validarId, opcion, texto } from '../../shared/api/validacion';
import { LiquidacionInaccesible } from '../core/liquidaciones';
import { LiquidacionesService } from '../services/liquidaciones.service';

const estadoValido = opcion('pendiente', 'pagada');
const referenciaValida = texto(100);

@Controller('liquidaciones')
@UseGuards(AuthGuard)
export class LiquidacionesController {
  constructor(private readonly liquidaciones: LiquidacionesService) {}

  /** El trabajador consulta sus propias liquidaciones. */
  @Get('me')
  misLiquidaciones(@Req() solicitud: SolicitudAutenticada, @Query('estado') estado?: string) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    return this.liquidaciones.delTrabajador(solicitud.user.sub, estado === undefined ? undefined : estadoValido(estado));
  }

  /** Administración consulta todas las liquidaciones, con filtro opcional por estado. */
  @Get()
  todas(@Req() solicitud: SolicitudAutenticada, @Query('estado') estado?: string) {
    exigirRol(solicitud.user.rolActivo, 'administrador');
    return this.liquidaciones.todas(estado === undefined ? undefined : estadoValido(estado));
  }

  /** Detalle: el trabajador solo ve las suyas; administración ve cualquiera. */
  @Get(':id')
  async obtener(@Req() solicitud: SolicitudAutenticada, @Param('id') id: string) {
    validarId(id);
    const rol = solicitud.user.rolActivo;
    if (rol !== 'trabajador' && rol !== 'administrador') {
      throw new ForbiddenException('Activa el rol trabajador o administrador.');
    }
    try {
      return await this.liquidaciones.obtener(id, rol === 'trabajador' ? solicitud.user.sub : undefined);
    } catch (error) {
      if (error instanceof LiquidacionInaccesible) throw new NotFoundException(error.message);
      throw error;
    }
  }

  /** Solo administración registra la referencia de la transferencia. Repetirlo conserva la primera. */
  @Put(':id/transferencia')
  async registrarTransferencia(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') id: string,
    @Body() cuerpo: Record<string, unknown> | undefined,
  ) {
    exigirRol(solicitud.user.rolActivo, 'administrador');
    validarId(id);
    const referencia = referenciaValida(cuerpo?.referencia);
    try {
      return await this.liquidaciones.registrarTransferencia(id, referencia, solicitud.user.sub);
    } catch (error) {
      if (error instanceof LiquidacionInaccesible) throw new NotFoundException(error.message);
      throw error;
    }
  }
}
