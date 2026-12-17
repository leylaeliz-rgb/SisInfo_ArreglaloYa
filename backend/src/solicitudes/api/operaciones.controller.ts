import { Controller, Req, UseGuards, Post, Patch, Put, Param, Body, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { resultado, exigirRol, id, texto, booleano, entero } from '../../shared/api/validacion';
import { OperacionesSolicitudesService } from '../services/operaciones.service';

@ApiTags('Solicitudes')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Se requiere una sesión válida con token Bearer.' })
@ApiForbiddenResponse({ description: 'El rol activo no permite esta operación.' })
@Controller('solicitudes')
@UseGuards(AuthGuard)
export class OperacionesSolicitudesController {
  constructor(private readonly operaciones: OperacionesSolicitudesService) {}

  @Post()
  @ApiOperation({
    summary: 'Publicar una solicitud de servicio',
    description: 'Requiere rol activo cliente. La solicitud queda disponible para trabajadores que coincidan.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        categoriaId: { type: 'string', example: '3', pattern: '^[1-9][0-9]{0,18}$' },
        zonaId: { type: 'string', example: '2', pattern: '^[1-9][0-9]{0,18}$' },
        titulo: { type: 'string', example: 'Reparación de grifo', minLength: 1, maxLength: 150 },
        descripcion: { type: 'string', example: 'El grifo de la cocina tiene una fuga.', minLength: 1, maxLength: 4000 },
        urgente: { type: 'boolean', example: false },
      },
      required: ['categoriaId', 'zonaId', 'titulo', 'descripcion', 'urgente'],
    },
  })
  @ApiCreatedResponse({
    description: 'Solicitud publicada.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '12' },
        titulo: { type: 'string', example: 'Reparación de grifo' },
        estado: { type: 'string', example: 'publicada' },
      },
      required: ['id', 'titulo', 'estado'],
    },
  })
  @ApiBadRequestResponse({ description: 'Identificadores o datos de entrada inválidos.' })
  @ApiConflictResponse({ description: 'La categoría o zona no existe o no está activa.' })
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

  // Permite al cliente volver a publicar una solicitud de su historial.
    @Post(':id/repetir')
  @ApiOperation({ summary: 'Publicar nuevamente una solicitud propia' })
  @ApiCreatedResponse({ description: 'Nueva solicitud publicada.' })
  @ApiConflictResponse({ description: 'La solicitud no se pudo repetir.' })
  solicitarNuevamente(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') solicitudId: string,
  ) {
    exigirRol(solicitud.user.rolActivo, 'cliente');

    return resultado(this.operaciones.solicitarNuevamente(
      solicitud.user.sub,
      id(solicitudId),
    ));
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Editar una solicitud publicada',
    description: 'Requiere rol activo cliente. Solo se puede editar una solicitud propia publicada que aún no tenga cotizaciones.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador de solicitud.',
    schema: { type: 'string', pattern: '^[1-9][0-9]{0,18}$', example: '12' },
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        titulo: { type: 'string', example: 'Reparación de grifo', minLength: 1, maxLength: 150 },
        descripcion: { type: 'string', example: 'El grifo de la cocina tiene una fuga.', minLength: 1, maxLength: 4000 },
      },
      required: ['titulo', 'descripcion'],
    },
  })
  @ApiOkResponse({
    description: 'Solicitud actualizada.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '12' },
        titulo: { type: 'string', example: 'Reparación de grifo' },
        descripcion: { type: 'string', example: 'El grifo de la cocina tiene una fuga.' },
        estado: { type: 'string', example: 'publicada' },
      },
      required: ['id', 'titulo', 'descripcion', 'estado'],
    },
  })
  @ApiBadRequestResponse({ description: 'Identificador o datos de entrada inválidos.' })
  @ApiConflictResponse({ description: 'La solicitud no está disponible para editar.' })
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

  @Put(':id/cancelacion')
  @ApiOperation({
    summary: 'Cancelar una solicitud de servicio',
    description: 'Requiere rol activo cliente. Solo se pueden cancelar solicitudes propias publicadas o que estén recibiendo ofertas.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador de solicitud.',
    schema: { type: 'string', pattern: '^[1-9][0-9]{0,18}$', example: '12' },
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        motivo: { type: 'string', example: 'Ya no necesito el servicio.', minLength: 1, maxLength: 1000 },
      },
      required: ['motivo'],
    },
  })
  @ApiOkResponse({
    description: 'Solicitud cancelada.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '12' },
        estado: { type: 'string', example: 'cancelada' },
      },
      required: ['id', 'estado'],
    },
  })
  @ApiBadRequestResponse({ description: 'Identificador o motivo inválido.' })
  @ApiConflictResponse({ description: 'La solicitud no está disponible para cancelar.' })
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

  @Post('directas/:id')
  @ApiOperation({
    summary: 'Publicar una solicitud directa para un trabajador',
    description: 'Requiere rol activo cliente. El identificador de la ruta corresponde al trabajador destinatario.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador del trabajador destinatario.',
    schema: { type: 'string', pattern: '^[1-9][0-9]{0,18}$', example: '8' },
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        categoriaId: { type: 'string', example: '3', pattern: '^[1-9][0-9]{0,18}$' },
        zonaId: { type: 'string', example: '2', pattern: '^[1-9][0-9]{0,18}$' },
        titulo: { type: 'string', example: 'Reparación de grifo', minLength: 1, maxLength: 150 },
        descripcion: { type: 'string', example: 'El grifo de la cocina tiene una fuga.', minLength: 1, maxLength: 4000 },
        urgente: { type: 'boolean', example: false },
      },
      required: ['categoriaId', 'zonaId', 'titulo', 'descripcion', 'urgente'],
    },
  })
  @ApiCreatedResponse({
    description: 'Solicitud directa publicada.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '12' },
        estado: { type: 'string', example: 'publicada' },
        titulo: { type: 'string', example: 'Reparación de grifo' },
      },
      required: ['id', 'estado', 'titulo'],
    },
  })
  @ApiBadRequestResponse({ description: 'Identificadores o datos de entrada inválidos.' })
  @ApiConflictResponse({
    description: 'El trabajador no está disponible, no está aprobado o no coincide con la categoría y zona indicadas.',
  })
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

  @Get('explorar')
  @ApiOperation({
    summary: 'Explorar solicitudes disponibles',
    description: 'Requiere rol activo trabajador aprobado. Ordena primero las solicitudes que coinciden con sus categorías y zonas de cobertura.',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    description: 'Número de página, comenzando en 1.',
    schema: { type: 'integer', minimum: 1, default: 1 },
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    description: 'Cantidad de solicitudes por página.',
    schema: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
  })
  @ApiOkResponse({
    description: 'Solicitudes disponibles en la página solicitada.',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '12' },
          titulo: { type: 'string', example: 'Reparación de grifo' },
          descripcion: { type: 'string', example: 'El grifo de la cocina tiene una fuga.' },
          zona_id: { type: 'string', example: '2' },
          categoria_id: { type: 'string', example: '3' },
          modalidad: { type: 'string', example: 'publica', enum: ['publica', 'directa'] },
          urgente: { type: 'boolean', example: false },
          prioridad_nivel: { type: 'integer', example: 0 },
        },
        required: ['id', 'titulo', 'descripcion', 'zona_id', 'categoria_id', 'modalidad', 'urgente', 'prioridad_nivel'],
      },
    },
  })
  @ApiBadRequestResponse({ description: 'Los parámetros page y limit deben ser enteros dentro de los límites permitidos.' })
  explorar(
    @Req() solicitud: SolicitudAutenticada,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    const pagina = entero(1, Number.MAX_SAFE_INTEGER)(Number(page ?? '1'));
    const limite = entero(1, 100)(Number(limit ?? '10'));
    return this.operaciones.explorar(
      solicitud.user.sub,
      pagina,
      limite,
    );
  }
}
