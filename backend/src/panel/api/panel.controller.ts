import { BadRequestException, Controller, Get, Param, Req, UseGuards, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse, ApiBearerAuth, ApiForbiddenResponse, ApiOkResponse, ApiOperation, ApiParam, ApiQuery,
  ApiTags, ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { opcion, exigirRol } from '../../shared/api/validacion';
import type { ConsultaPanel } from '../core/panel.repository';
import { PanelService } from '../services/panel.service';

const consultasDelPanel: ConsultaPanel[] = [
  'categorias', 'zonas', 'profesionales', 'resumen', 'trabajador', 'servicios',
  'cotizaciones', 'trabajadores', 'apelaciones', 'reclamos', 'suspensiones', 'verificaciones',
];

@ApiTags('Panel')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Falta el token de acceso o ya venció.' })
@Controller('panel')
@UseGuards(AuthGuard)
export class PanelController {
  constructor(private readonly panel: PanelService) {}

  @Get(':consulta')
  @ApiOperation({
    summary: 'Consultar un listado o indicador del panel',
    description:
      'Una sola ruta con varias consultas de lectura. El valor de `consulta` elige cuál se ejecuta. ' +
      'Los resultados siempre son una lista; cada consulta devuelve a lo sumo 100 filas (500 en `profesionales`).\n\n' +
      '| consulta | Quién puede | Qué devuelve |\n' +
      '|---|---|---|\n' +
      '| `resumen` | administrador | Contadores: usuarios activos, trabajadores aprobados, solicitudes abiertas, servicios activos, reclamos y verificaciones pendientes. Admite `desde` y `hasta`. |\n' +
      '| `categorias` | administrador | Categorías de servicio (id, código, nombre, descripción, activa). |\n' +
      '| `zonas` | administrador | Zonas y macrodistritos (id, nombre, tipo, zona padre, activa). |\n' +
      '| `profesionales` | administrador | Trabajadores con perfil: id y nombre (hasta 500). |\n' +
      '| `trabajador` | cualquier usuario | El perfil profesional propio: descripción, zona base, disponibilidad, verificación, categorías, zonas y franjas. |\n' +
      '| `trabajadores` | cualquier usuario | Directorio de trabajadores aprobados y disponibles, sin pausa ni suspensión, sin incluir al propio usuario. Incluye descripción, zona, especialidades y reputación (promedio null y total cero cuando no hay calificaciones). |\n' +
      '| `servicios` | cliente o trabajador | Servicios propios según el rol activo, con precios acordados, propuestas de precio y pagos. |\n' +
      '| `cotizaciones` | cliente o trabajador | Cotizaciones propias según el rol activo. |\n' +
      '| `reclamos` | cualquiera | Administrador: todos. Cliente: los que presentó. Trabajador: los de sus servicios. |\n' +
      '| `apelaciones` | cualquiera | Las propias; el administrador ve todas. |\n' +
      '| `suspensiones` | cualquiera | Las suspensiones propias de un trabajador. |\n' +
      '| `verificaciones` | cualquiera | Las solicitudes de verificación propias, con documentos y criterios; el administrador ve todas. |\n\n' +
      'Los filtros `desde` y `hasta` solo afectan a `resumen`; en las demás consultas se validan pero no filtran.',
  })
  @ApiParam({ name: 'consulta', enum: consultasDelPanel, description: 'Consulta que se desea ejecutar.', example: 'resumen' })
  @ApiQuery({ name: 'desde', required: false, description: 'Fecha inicial inclusive, formato AAAA-MM-DD. Solo aplica a `resumen`.', example: '2026-12-01' })
  @ApiQuery({ name: 'hasta', required: false, description: 'Fecha final inclusive, formato AAAA-MM-DD. Debe ser igual o posterior a `desde`.', example: '2026-12-31' })
  @ApiOkResponse({
    description: 'Lista de filas de la consulta. Los campos dependen de la consulta elegida.',
    schema: {
      type: 'array',
      items: { type: 'object', additionalProperties: true },
      example: [{
        usuarios: 120, trabajadores_aprobados: 18, solicitudes_abiertas: 7,
        servicios_activos: 5, reclamos_pendientes: 1, verificaciones_pendientes: 2,
      }],
    },
  })
  @ApiBadRequestResponse({ description: 'La consulta no existe, o las fechas no tienen formato AAAA-MM-DD válido o `desde` es posterior a `hasta`.' })
  @ApiForbiddenResponse({ description: 'La consulta (`resumen`, `categorias`, `zonas` o `profesionales`) exige el rol activo administrador.' })
  consultar(@Req() solicitud: SolicitudAutenticada, @Param('consulta') entrada: string, @Query('desde') desde?: string, @Query('hasta') hasta?: string) {
    const consulta = opcion('categorias', 'zonas', 'profesionales', 'resumen', 'trabajador', 'servicios', 'cotizaciones', 'trabajadores', 'apelaciones', 'reclamos', 'suspensiones', 'verificaciones', 'alertas_documentos')(entrada) as ConsultaPanel;
    if (consulta === 'resumen' || consulta === 'profesionales' || consulta === 'categorias' || consulta === 'zonas') exigirRol(solicitud.user.rolActivo, 'administrador');
    for (const fecha of [desde, hasta]) {
      if (fecha !== undefined && (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(fecha) ||
          !Number.isFinite(Date.parse(fecha)) || new Date(fecha).toISOString().slice(0, 10) !== fecha)) {
        throw new BadRequestException('Usa fechas válidas con formato AAAA-MM-DD.');
      }
    }
    if (desde && hasta && desde > hasta) throw new BadRequestException('La fecha inicial debe ser anterior a la final.');
    return this.panel.consultar(consulta, solicitud.user.sub, solicitud.user.rolActivo === 'administrador', solicitud.user.rolActivo, desde, hasta);
  }
}
