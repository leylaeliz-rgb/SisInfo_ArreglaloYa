import { Delete, Controller, Req, UseGuards, Post, Put, Param, Body, Get } from '@nestjs/common';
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
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { resultado, exigirRol, id, texto, opcion } from '../../shared/api/validacion';
import { OperacionesReclamosService } from '../services/operaciones.service';

@ApiTags('Reclamos')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Se requiere una sesión válida con token Bearer.' })
@ApiForbiddenResponse({ description: 'El rol activo no permite esta operación.' })
@Controller('reclamos')
@UseGuards(AuthGuard)
export class OperacionesReclamosController {
  constructor(private readonly operaciones: OperacionesReclamosService) {}

  @Post('servicios/:id')
  @ApiOperation({
    summary: 'Presentar un reclamo sobre un servicio',
    description: 'Requiere rol activo cliente. Solo se puede reclamar un servicio propio finalizado dentro de los siete días posteriores.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador del servicio.',
    schema: { type: 'string', pattern: '^[1-9][0-9]{0,18}$', example: '9' },
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        descripcion: { type: 'string', example: 'La fuga volvió a aparecer a los dos días.', minLength: 1, maxLength: 4000 },
        tipo: { type: 'string', enum: ['tecnico', 'financiero', 'otro'], example: 'tecnico' },
      },
      required: ['descripcion', 'tipo'],
    },
  })
  @ApiCreatedResponse({
    description: 'Reclamo registrado.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '4' },
        estado: { type: 'string', enum: ['pendiente'], example: 'pendiente' },
      },
      required: ['id', 'estado'],
    },
  })
  @ApiBadRequestResponse({ description: 'El identificador, la descripción o el tipo no son válidos.' })
  @ApiConflictResponse({ description: 'El servicio no cumple las condiciones para presentar un reclamo.' })
  presentar(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
    @Body() cuerpo: Record<string, unknown> | undefined,
  ) {
    exigirRol(solicitud.user.rolActivo, 'cliente');
    return resultado(this.operaciones.presentar(
      solicitud.user.sub,
      id(recursoId),
      texto(4000)(cuerpo?.descripcion),
      opcion('tecnico', 'financiero', 'otro')(cuerpo?.tipo),
    ));
  }

  @Put(':id/resolucion')
  @ApiOperation({
    summary: 'Resolver un reclamo',
    description: 'Requiere rol activo administrador. Solo se pueden resolver reclamos pendientes o en revisión.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador de reclamo.',
    schema: { type: 'string', pattern: '^[1-9][0-9]{0,18}$', example: '4' },
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        estado: { type: 'string', enum: ['resuelto', 'rechazado'], example: 'resuelto' },
        resultado: { type: 'string', example: 'Se reparó la fuga y se verificó el funcionamiento.', minLength: 1, maxLength: 4000 },
      },
      required: ['estado', 'resultado'],
    },
  })
  @ApiOkResponse({
    description: 'Decisión del reclamo registrada.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '4' },
        estado: { type: 'string', enum: ['resuelto', 'rechazado'], example: 'resuelto' },
      },
      required: ['id', 'estado'],
    },
  })
  @ApiBadRequestResponse({ description: 'El identificador, estado o resultado no son válidos.' })
  @ApiConflictResponse({ description: 'El reclamo no está disponible para resolución.' })
  resolver(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
    @Body() cuerpo: Record<string, unknown> | undefined,
  ) {
    exigirRol(solicitud.user.rolActivo, 'administrador');
    return resultado(this.operaciones.resolver(
      solicitud.user.sub,
      id(recursoId),
      opcion('resuelto', 'rechazado')(cuerpo?.estado),
      texto(4000)(cuerpo?.resultado),
    ));
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Retirar un reclamo pendiente',
    description: 'Requiere rol activo cliente. Solo el cliente que presentó el reclamo puede retirarlo mientras esté pendiente.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador de reclamo.',
    schema: { type: 'string', pattern: '^[1-9][0-9]{0,18}$', example: '4' },
  })
  @ApiOkResponse({
    description: 'Reclamo retirado y marcado como rechazado.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '4' },
        estado: { type: 'string', enum: ['rechazado'], example: 'rechazado' },
      },
      required: ['id', 'estado'],
    },
  })
  @ApiBadRequestResponse({ description: 'El identificador del reclamo no es válido.' })
  @ApiConflictResponse({ description: 'El reclamo no pertenece al cliente o ya no está pendiente.' })
  retirar(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
  ) {
    exigirRol(solicitud.user.rolActivo, 'cliente');
    return resultado(this.operaciones.retirar(solicitud.user.sub, id(recursoId)));
  }

  @Get(':id/historial-asignaciones')
  @ApiOperation({
    summary: 'Consultar el historial de asignaciones de un reclamo',
    description: 'Requiere rol activo administrador. Devuelve los cambios de responsable en orden cronológico inverso.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador de reclamo.',
    schema: { type: 'string', pattern: '^[1-9][0-9]{0,18}$', example: '4' },
  })
  @ApiOkResponse({
    description: 'Cambios de asignación registrados para el reclamo.',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          reclamo_id: { type: 'string', example: '4' },
          responsable_anterior: { type: 'string', nullable: true, example: '2' },
          responsable_nuevo: { type: 'string', example: '3' },
          cambiado_por: { type: 'string', example: '1' },
          origen: { type: 'string', example: 'manual' },
          motivo: { type: 'string', example: 'Reasignación por carga de trabajo.' },
          cambiado_en: { type: 'string', format: 'date-time', example: '2026-12-12T18:00:00.000Z' },
        },
        required: ['reclamo_id', 'responsable_anterior', 'responsable_nuevo', 'cambiado_por', 'origen', 'motivo', 'cambiado_en'],
      },
    },
  })
  @ApiBadRequestResponse({ description: 'El identificador del reclamo no es válido.' })
  historialAsignaciones(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
  ) {
    exigirRol(solicitud.user.rolActivo, 'administrador');
    return this.operaciones.historialAsignaciones(id(recursoId));
  }

  @Put(':id/reasignacion')
  @ApiOperation({
    summary: 'Reasignar un reclamo escalado',
    description: 'Requiere rol activo administrador. El nuevo responsable debe ser una cuenta activa con rol administrador.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador de reclamo.',
    schema: { type: 'string', pattern: '^[1-9][0-9]{0,18}$', example: '4' },
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        nuevoResponsableId: { type: 'string', example: '3', pattern: '^[1-9][0-9]{0,18}$' },
        motivo: { type: 'string', example: 'Reasignación por carga de trabajo.', minLength: 1, maxLength: 4000 },
      },
      required: ['nuevoResponsableId', 'motivo'],
    },
  })
  @ApiOkResponse({
    description: 'Reclamo reasignado.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '4' },
        estado: { type: 'string', enum: ['pendiente', 'en_revision'], example: 'en_revision' },
        asignado_a: { type: 'string', example: '3' },
        escalado_en: { type: 'string', format: 'date-time', example: '2026-12-12T17:00:00.000Z' },
      },
      required: ['id', 'estado', 'asignado_a', 'escalado_en'],
    },
  })
  @ApiBadRequestResponse({ description: 'El identificador, el nuevo responsable o el motivo no son válidos.' })
  @ApiConflictResponse({ description: 'El reclamo no está escalado/disponible o el nuevo responsable no es válido.' })
reasignar(
  @Req() solicitud: SolicitudAutenticada,
  @Param('id') recursoId: string,
  @Body() cuerpo: Record<string, unknown> | undefined,
) {
  exigirRol(solicitud.user.rolActivo, 'administrador');

  return resultado(
    this.operaciones.reasignar(
      solicitud.user.sub,
      id(recursoId),
      id(cuerpo?.nuevoResponsableId),
      texto(4000)(cuerpo?.motivo),
    ),
  );
}
}