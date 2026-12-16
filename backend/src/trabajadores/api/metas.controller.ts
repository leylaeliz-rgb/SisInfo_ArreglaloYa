import { BadRequestException, Body, ConflictException, Controller, Get, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { entero, exigirRol } from '../../shared/api/validacion';
import { MetasTrabajadorService } from '../services/metas.service';

@Controller('trabajadores/me/metas')
@ApiTags('Trabajadores')
@ApiBearerAuth()
@UseGuards(AuthGuard)
export class MetasTrabajadorController {
  constructor(private readonly metas: MetasTrabajadorService) {}

  @Put()
  @ApiOperation({
    summary: 'Establecer o editar la meta mensual',
    description: 'Guarda la meta de servicios finalizados (1 a 90) de un mes. Si ya existe, la reemplaza.',
  })
  @ApiResponse({ status: 200, description: 'Meta guardada.' })
  @ApiResponse({ status: 400, description: 'Año, mes o meta inválidos.' })
  @ApiResponse({ status: 403, description: 'Debe tener activo el rol trabajador.' })
  @ApiResponse({ status: 409, description: 'No existe el perfil profesional.' })
  async guardar(
    @Req() solicitud: SolicitudAutenticada,
    @Body() cuerpo: Record<string, unknown> | null,
  ) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    const anio = entero(2020, 2100)(cuerpo?.anio);
    const mes = entero(1, 12)(cuerpo?.mes);
    const metaServicios = entero(1, 90)(cuerpo?.metaServicios);//limite de 90 servicios por mes, para evitar que se rompa la estadística de progreso

    const guardada = await this.metas.guardar(solicitud.user.sub, anio, mes, metaServicios);
    if (!guardada) {
      throw new ConflictException('Crea el perfil profesional antes de fijar una meta.');
    }
    return { anio, mes, metaServicios };
  }

  @Get('progreso')
  @ApiOperation({
    summary: 'Progreso de la meta mensual',
    description: 'Devuelve meta, servicios finalizados y porcentaje. Sin anio y mes usa el mes actual de Bolivia.',
  })
  @ApiResponse({ status: 200, description: 'Progreso del mes. metaServicios y porcentaje son null si no hay meta.' })
  @ApiResponse({ status: 400, description: 'Año o mes inválidos.' })
  @ApiResponse({ status: 403, description: 'Debe tener activo el rol trabajador.' })
  progreso(
    @Req() solicitud: SolicitudAutenticada,
    @Query('anio') anioTexto?: string,
    @Query('mes') mesTexto?: string,
  ) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    const { anio, mes } = this.periodo(anioTexto, mesTexto);
    return this.metas.progreso(solicitud.user.sub, anio, mes);
  }

  private periodo(anioTexto?: string, mesTexto?: string) {
    if (anioTexto === undefined && mesTexto === undefined) {
      const [anio, mes] = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit',
      }).format(new Date()).split('-').map(Number);
      return { anio, mes };
    }
    if (anioTexto === undefined || mesTexto === undefined) {
      throw new BadRequestException('Envía anio y mes juntos, o ninguno.');
    }
    return { anio: entero(2020, 2100)(Number(anioTexto)), mes: entero(1, 12)(Number(mesTexto)) };
  }
}