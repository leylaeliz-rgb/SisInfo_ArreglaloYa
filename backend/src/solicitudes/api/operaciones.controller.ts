import { Controller, Req, UseGuards, Post, Patch, Put, Param, Body, Get } from '@nestjs/common';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { resultado, exigirRol, id, texto, booleano } from '../../shared/api/validacion';
import { OperacionesSolicitudesService } from '../services/operaciones.service';
import { ApiBearerAuth, ApiTags, ApiOperation, ApiParam, ApiBody, ApiOkResponse, ApiCreatedResponse, ApiBadRequestResponse, ApiUnauthorizedResponse, ApiForbiddenResponse, ApiNotFoundResponse, ApiConflictResponse } from '@nestjs/swagger';

@ApiTags('Solicitudes')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token ausente, inválido o vencido.' })
@Controller('solicitudes')
@UseGuards(AuthGuard)
export class OperacionesSolicitudesController {
  constructor(private readonly operaciones: OperacionesSolicitudesService) {}

  @ApiOperation({ summary: 'Publicar una solicitud de servicio', description: 'Requiere rol activo cliente. El indicador de urgencia es opcional.' })
  @ApiBody({ schema: { type: 'object', required: ['categoriaId', 'zonaId', 'titulo', 'descripcion'], properties: { categoriaId: { type: 'integer', minimum: 1 }, zonaId: { type: 'integer', minimum: 1 }, titulo: { type: 'string', maxLength: 150 }, descripcion: { type: 'string', maxLength: 4000 }, urgente: { type: 'boolean' } } } })
  @ApiCreatedResponse({ description: 'Solicitud publicada.' })
  @ApiBadRequestResponse({ description: 'Categoría, zona o datos de solicitud inválidos.' })
  @ApiForbiddenResponse({ description: 'Se requiere el rol cliente.' })
  @ApiConflictResponse({ description: 'No se pudo publicar con el estado actual de la cuenta.' })
  @Post()
  publicar(
    @Req() solicitud: SolicitudAutenticada,
    @Body() cuerpo: Record<string, unknown> | undefined,
  ) {
    exigirRol(solicitud.user.rolActivo, 'cliente');
    return resultado(this.operaciones.publicar(
      solicitud.user.sub,
      id(cuerpo?.categoriaId),
      id(cuerpo?.zonaId),
      texto(150)(cuerpo?.titulo),
      texto(4000)(cuerpo?.descripcion),
      booleano(cuerpo?.urgente),
    ));
  }

  @ApiOperation({ summary: 'Editar una solicitud propia', description: 'Requiere rol activo cliente.' })
  @ApiParam({ name: 'id', description: 'Identificador de la solicitud', type: Number })
  @ApiBody({ schema: { type: 'object', required: ['titulo', 'descripcion'], properties: { titulo: { type: 'string', maxLength: 150 }, descripcion: { type: 'string', maxLength: 4000 } } } })
  @ApiOkResponse({ description: 'Solicitud actualizada.' })
  @ApiBadRequestResponse({ description: 'Identificador o contenido no válido.' })
  @ApiForbiddenResponse({ description: 'Se requiere el rol cliente o la solicitud no pertenece a la cuenta.' })
  @ApiConflictResponse({ description: 'La solicitud no se puede editar en el estado actual.' })
  @Patch(':id')
  editar(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
    @Body() cuerpo: Record<string, unknown> | undefined,
  ) {
    exigirRol(solicitud.user.rolActivo, 'cliente');
    return resultado(this.operaciones.editar(
      solicitud.user.sub,
      id(recursoId),
      texto(150)(cuerpo?.titulo),
      texto(4000)(cuerpo?.descripcion),
    ));
  }

  @ApiOperation({ summary: 'Cancelar una solicitud propia', description: 'Requiere rol activo cliente.' })
  @ApiParam({ name: 'id', description: 'Identificador de la solicitud', type: Number })
  @ApiBody({ schema: { type: 'object', required: ['motivo'], properties: { motivo: { type: 'string', maxLength: 1000 } } } })
  @ApiOkResponse({ description: 'Solicitud cancelada.' })
  @ApiBadRequestResponse({ description: 'Identificador o motivo no válido.' })
  @ApiForbiddenResponse({ description: 'Se requiere rol cliente o la solicitud no pertenece a la cuenta.' })
  @ApiConflictResponse({ description: 'La solicitud no se puede cancelar en el estado actual.' })
  @Put(':id/cancelacion')
  cancelar(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
    @Body() cuerpo: Record<string, unknown> | undefined,
  ) {
    exigirRol(solicitud.user.rolActivo, 'cliente');
    return resultado(this.operaciones.cancelar(
      solicitud.user.sub,
      id(recursoId),
      texto(1000)(cuerpo?.motivo),
    ));
  }

  @ApiOperation({ summary: 'Crear una solicitud dirigida a un trabajador', description: 'Requiere rol activo cliente.' })
  @ApiParam({ name: 'id', description: 'Identificador del trabajador destinatario', type: Number })
  @ApiBody({ schema: { type: 'object', required: ['categoriaId', 'zonaId', 'titulo', 'descripcion'], properties: { categoriaId: { type: 'integer', minimum: 1 }, zonaId: { type: 'integer', minimum: 1 }, titulo: { type: 'string', maxLength: 150 }, descripcion: { type: 'string', maxLength: 4000 }, urgente: { type: 'boolean' } } } })
  @ApiCreatedResponse({ description: 'Solicitud dirigida publicada.' })
  @ApiBadRequestResponse({ description: 'Identificador o datos de solicitud inválidos.' })
  @ApiForbiddenResponse({ description: 'Se requiere el rol cliente.' })
  @ApiNotFoundResponse({ description: 'Trabajador o ubicación no encontrados.' })
  @ApiConflictResponse({ description: 'El trabajador no está disponible para recibir la solicitud.' })
  @Post('directas/:id')
  publicarDirecta(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
    @Body() cuerpo: Record<string, unknown> | undefined,
  ) {
    exigirRol(solicitud.user.rolActivo, 'cliente');
    return resultado(this.operaciones.publicarDirecta(
      solicitud.user.sub,
      id(recursoId),
      id(cuerpo?.categoriaId),
      id(cuerpo?.zonaId),
      texto(150)(cuerpo?.titulo),
      texto(4000)(cuerpo?.descripcion),
      booleano(cuerpo?.urgente),
    ));
  }

  @ApiOperation({ summary: 'Explorar solicitudes disponibles', description: 'Requiere rol activo trabajador.' })
  @ApiOkResponse({ description: 'Solicitudes públicas compatibles con el trabajador.' })
  @ApiForbiddenResponse({ description: 'Se requiere el rol trabajador.' })
  @Get('explorar')
  explorar(
    @Req() solicitud: SolicitudAutenticada,
  ) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    return this.operaciones.explorar(
      solicitud.user.sub,
    );
  }
}
