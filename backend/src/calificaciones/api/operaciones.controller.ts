import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Delete, Controller, Req, UseGuards, Put, Param, Body, Get } from '@nestjs/common';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { resultado, exigirRol, id, entero, texto } from '../../shared/api/validacion';
import { OperacionesCalificacionesService } from '../services/operaciones.service';

@ApiTags('Calificaciones')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Se requiere una sesión válida con token Bearer.' })
@Controller('calificaciones')
@UseGuards(AuthGuard)
export class OperacionesCalificacionesController {
  constructor(private readonly operaciones: OperacionesCalificacionesService) {}

  @Put(':id')
  @ApiOperation({
    summary: 'Calificar al trabajador de un servicio',
    description:
      'El cliente del servicio finalizado puede crear su calificación o editarla mientras siga vigente. El identificador de la ruta corresponde al servicio.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador de servicio.',
    schema: {
      type: 'string',
      pattern: '^[1-9][0-9]{0,18}$',
      example: '12',
      description: 'Entero positivo en texto, hasta 9223372036854775807.',
    },
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        estrellas: { type: 'integer', example: 5, minimum: 1, maximum: 5 },
        comentario: {
          type: 'string',
          example: 'Terminó el trabajo en el horario acordado.',
          minLength: 1,
          maxLength: 2000,
        },
      },
      required: ['estrellas', 'comentario'],
    },
  })
  @ApiOkResponse({
    description: 'Calificación guardada.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '7' },
        servicio_id: { type: 'string', example: '12' },
        estrellas: { type: 'integer', example: 5, minimum: 1, maximum: 5 },
        comentario: { type: 'string', example: 'Terminó el trabajo en el horario acordado.' },
      },
      required: ['id', 'servicio_id', 'estrellas', 'comentario'],
    },
  })
  @ApiBadRequestResponse({ description: 'Identificador o datos de entrada inválidos.' })
  @ApiForbiddenResponse({ description: 'El rol activo no permite esta operación.' })
  @ApiConflictResponse({
    description: 'El servicio no está disponible para calificar o la calificación ya fue retirada.',
  })
  guardar(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
    @Body() cuerpo: Record<string, unknown> | undefined,
  ) {
    exigirRol(solicitud.user.rolActivo, 'cliente');
    return resultado(this.operaciones.guardar(
      solicitud.user.sub,
      id(recursoId),
      entero(1, 5)(cuerpo?.estrellas),
      texto(2000)(cuerpo?.comentario),
    ));
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Retirar mi calificación',
    description:
      'El cliente retira su calificación por identificador de servicio. Si ya estaba retirada, conserva la fecha original. Sin una calificación propia para ese servicio devuelve una lista vacía.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador de servicio.',
    schema: {
      type: 'string',
      pattern: '^[1-9][0-9]{0,18}$',
      example: '12',
      description: 'Entero positivo en texto, hasta 9223372036854775807.',
    },
  })
  @ApiOkResponse({
    description: 'Filas de la calificación retirada (cero o una).',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '7' },
          retirada_en: { type: 'string', example: '2026-12-08T14:30:00.000Z', format: 'date-time' },
        },
        required: ['id', 'retirada_en'],
      },
    },
  })
  @ApiBadRequestResponse({ description: 'Identificador inválido.' })
  @ApiForbiddenResponse({ description: 'El rol activo no permite esta operación.' })
  retirar(@Req() solicitud: SolicitudAutenticada, @Param('id') recursoId: string) {
    exigirRol(solicitud.user.rolActivo, 'cliente');
    return resultado(this.operaciones.retirar(solicitud.user.sub, id(recursoId)));
  }

  @Get('trabajadores/:id')
  @ApiOperation({
    summary: 'Consultar la reputación de un trabajador',
    description:
      'Cualquier cuenta con sesión puede consultar un perfil aprobado. El cálculo excluye calificaciones retiradas. Sin calificaciones, el promedio es null y los conteos son cero.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador de trabajador.',
    schema: {
      type: 'string',
      pattern: '^[1-9][0-9]{0,18}$',
      example: '12',
      description: 'Entero positivo en texto, hasta 9223372036854775807.',
    },
  })
  @ApiOkResponse({
    description: 'Promedio decimal como texto y conteos por puntuación.',
    schema: {
      type: 'object',
      properties: {
        total: { type: 'integer', example: 3 },
        promedio: { type: 'string', example: '4.67', nullable: true },
        cinco_estrellas: { type: 'integer', example: 2 },
        cuatro_estrellas: { type: 'integer', example: 1 },
        tres_o_menos: { type: 'integer', example: 0 },
      },
      required: ['total', 'promedio', 'cinco_estrellas', 'cuatro_estrellas', 'tres_o_menos'],
    },
  })
  @ApiBadRequestResponse({ description: 'Identificador inválido.' })
  @ApiConflictResponse({ description: 'El perfil no existe o no está aprobado.' })
  reputacion(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
  ) {
    return resultado(this.operaciones.reputacion(
      solicitud.user.sub,
      id(recursoId),
    ));
  }

  @Put('servicios/:id/evaluacion-interna')
  @ApiOperation({
    summary: 'Evaluar internamente al cliente',
    description:
      'El trabajador asignado a un servicio finalizado puede registrar o actualizar la evaluación de su cliente.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador de servicio.',
    schema: {
      type: 'string',
      pattern: '^[1-9][0-9]{0,18}$',
      example: '12',
      description: 'Entero positivo en texto, hasta 9223372036854775807.',
    },
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        valoracion: { type: 'integer', example: 5, minimum: 1, maximum: 5 },
        descripcion: {
          type: 'string',
          example: 'El cliente facilitó el acceso a la vivienda.',
          minLength: 1,
          maxLength: 2000,
        },
      },
      required: ['valoracion', 'descripcion'],
    },
  })
  @ApiOkResponse({
    description: 'Evaluación interna guardada.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '5' },
        servicio_id: { type: 'string', example: '12' },
        valoracion: { type: 'integer', example: 5, minimum: 1, maximum: 5 },
      },
      required: ['id', 'servicio_id', 'valoracion'],
    },
  })
  @ApiBadRequestResponse({ description: 'Identificador o datos de entrada inválidos.' })
  @ApiForbiddenResponse({ description: 'El rol activo no permite esta operación.' })
  @ApiConflictResponse({ description: 'El servicio no pertenece al trabajador o no está finalizado.' })
  evaluarCliente(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
    @Body() cuerpo: Record<string, unknown> | undefined,
  ) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    return resultado(this.operaciones.evaluarCliente(
      solicitud.user.sub,
      id(recursoId),
      entero(1, 5)(cuerpo?.valoracion),
      texto(2000)(cuerpo?.descripcion),
    ));
  }

  @Get('clientes/:id/evaluaciones-internas')
  @ApiOperation({
    summary: 'Consultar las evaluaciones internas de un cliente',
    description:
      'El trabajador debe estar aprobado y tener un servicio vigente con ese cliente. Si no cumple esas condiciones o consulta su propia cuenta, obtiene una lista vacía. Devuelve hasta 100 evaluaciones.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador de cliente.',
    schema: {
      type: 'string',
      pattern: '^[1-9][0-9]{0,18}$',
      example: '12',
      description: 'Entero positivo en texto, hasta 9223372036854775807.',
    },
  })
  @ApiOkResponse({
    description: 'Referencias internas disponibles para ese trabajador.',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          valoracion: { type: 'integer', example: 5, minimum: 1, maximum: 5, nullable: true },
          descripcion: { type: 'string', example: 'El cliente facilitó el acceso a la vivienda.' },
          creada_en: { type: 'string', example: '2026-12-08T14:30:00.000Z', format: 'date-time' },
        },
        required: ['valoracion', 'descripcion', 'creada_en'],
      },
    },
  })
  @ApiBadRequestResponse({ description: 'Identificador inválido.' })
  @ApiForbiddenResponse({ description: 'El rol activo no permite esta operación.' })
  referenciasCliente(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
  ) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    return this.operaciones.referenciasCliente(
      solicitud.user.sub,
      id(recursoId),
    );
  }
}
