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
import { BadRequestException, Get, Patch, Controller, Req, UseGuards, Put, Param, Post, Body } from '@nestjs/common';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { resultado, exigirRol, id, texto, opcion, fechaCalendario } from '../../shared/api/validacion';
import { OperacionesAdministracionService } from '../services/operaciones.service';

@ApiTags('Administración')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Se requiere una sesión válida con token Bearer.' })
@ApiForbiddenResponse({ description: 'El rol activo no permite esta operación.' })
@Controller('administracion')
@UseGuards(AuthGuard)
export class OperacionesAdministracionController {
  constructor(private readonly operaciones: OperacionesAdministracionService) {}

  @Put('suspensiones/:id/revocacion')
  @ApiOperation({
    summary: 'Revocar una suspensión',
    description:
      'Administración. Revoca una suspensión activa o programada. Si ninguna fila cumple las condiciones, devuelve una lista vacía.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador de suspensión.',
    schema: {
      type: 'string',
      pattern: '^[1-9][0-9]{0,18}$',
      example: '12',
      description: 'Entero positivo en texto, hasta 9223372036854775807.',
    },
  })
  @ApiOkResponse({
    description: 'Filas revocadas (cero o una).',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: { id: { type: 'string', example: '8' }, estado: { type: 'string', example: 'revocada' } },
        required: ['id', 'estado'],
      },
    },
  })
  @ApiBadRequestResponse({ description: 'Identificador inválido.' })
  revocarSuspension(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
  ) {
    exigirRol(solicitud.user.rolActivo, 'administrador');
    return resultado(this.operaciones.revocarSuspension(
      solicitud.user.sub,
      id(recursoId),
    ));
  }

  @Post('suspensiones')
  @ApiOperation({
    summary: 'Registrar una suspensión por fechas',
    description:
      'Administración. Registra una incidencia confirmada y suspende al trabajador desde hoy o desde una fecha futura. Las fechas se interpretan en America/La_Paz. El último día indicado está incluido.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        trabajadorId: {
          type: 'string',
          example: '12',
          pattern: '^[1-9][0-9]{0,18}$',
          description: 'Entero positivo en texto, hasta 9223372036854775807.',
        },
        motivo: {
          type: 'string',
          example: 'Incumplimiento del horario acordado.',
          minLength: 1,
          maxLength: 2000,
        },
        iniciaEn: { type: 'string', example: '2027-02-15', format: 'date' },
        terminaEn: { type: 'string', example: '2027-02-16', format: 'date' },
      },
      required: ['trabajadorId', 'motivo', 'iniciaEn', 'terminaEn'],
    },
  })
  @ApiCreatedResponse({
    description: 'Suspensión activa o programada.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '8' },
        trabajador_id: { type: 'string', example: '12' },
        motivo: { type: 'string', example: 'Incumplimiento del horario acordado.' },
        estado: { type: 'string', example: 'programada' },
        inicia_en: { type: 'string', example: '2026-12-08T14:30:00.000Z', format: 'date-time' },
        termina_en: { type: 'string', example: '2027-02-17T04:00:00.000Z', format: 'date-time' },
        duracion_dias: { type: 'integer', example: 2 },
      },
      required: ['id', 'trabajador_id', 'motivo', 'estado', 'inicia_en', 'termina_en', 'duracion_dias'],
    },
  })
  @ApiBadRequestResponse({ description: 'Datos inválidos o fecha final anterior a la inicial.' })
  @ApiConflictResponse({
    description:
      'Trabajador inexistente, fecha inicial pasada o período superpuesto con otra suspensión activa o programada.',
  })
  registrarSuspension(
    @Req() solicitud: SolicitudAutenticada,
    @Body() cuerpo: Record<string, unknown> | undefined,
  ) {
    exigirRol(solicitud.user.rolActivo, 'administrador');
    const trabajadorId = id(cuerpo?.trabajadorId);
    const motivo = texto(2000)(cuerpo?.motivo);
    const iniciaEn = fechaCalendario(cuerpo?.iniciaEn);
    const terminaEn = fechaCalendario(cuerpo?.terminaEn);
    if (terminaEn < iniciaEn) {
      throw new BadRequestException('La fecha final debe ser igual o posterior a la fecha inicial.');
    }
    return resultado(this.operaciones.registrarSuspension(
      solicitud.user.sub, trabajadorId, motivo, iniciaEn, terminaEn,
    ));
  }

  @Post('incidencias')
  @ApiOperation({
    summary: 'Registrar una incidencia disciplinaria',
    description: 'Administración. Abre una incidencia para un trabajador con perfil registrado.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        trabajadorId: {
          type: 'string',
          example: '12',
          pattern: '^[1-9][0-9]{0,18}$',
          description: 'Entero positivo en texto, hasta 9223372036854775807.',
        },
        motivo: {
          type: 'string',
          example: 'Incumplimiento del horario acordado.',
          minLength: 1,
          maxLength: 2000,
        },
      },
      required: ['trabajadorId', 'motivo'],
    },
  })
  @ApiCreatedResponse({
    description: 'Incidencia registrada.',
    schema: {
      type: 'object',
      properties: { id: { type: 'string', example: '8' }, estado: { type: 'string', example: 'pendiente' } },
      required: ['id', 'estado'],
    },
  })
  @ApiBadRequestResponse({ description: 'Identificador o datos de entrada inválidos.' })
  @ApiConflictResponse({ description: 'El trabajador carece de perfil.' })
  registrarIncidencia(
    @Req() solicitud: SolicitudAutenticada,
    @Body('trabajadorId') trabajador: unknown,
    @Body('motivo') motivo: unknown,
  ) {
    exigirRol(solicitud.user.rolActivo, 'administrador');
    return resultado(this.operaciones.registrarIncidencia(
      solicitud.user.sub, id(trabajador), texto(2000)(motivo),
    ));
  }

  @Get('incidencias')
  @ApiOperation({
    summary: 'Consultar incidencias disciplinarias',
    description: 'Administración. Devuelve hasta 100 incidencias, desde la más reciente.',
  })
  @ApiOkResponse({
    description: 'Listado de incidencias.',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '9' },
          trabajador_id: { type: 'string', example: '12' },
          servicio_id: { type: 'string', example: '4', nullable: true },
          motivo: { type: 'string', example: 'Incumplimiento del horario acordado.' },
          estado: { type: 'string', example: 'pendiente' },
          reportada_en: { type: 'string', example: '2026-12-08T14:30:00.000Z', format: 'date-time' },
          revisada_en: { type: 'string', example: null, format: 'date-time', nullable: true },
        },
        required: ['id', 'trabajador_id', 'servicio_id', 'motivo', 'estado', 'reportada_en', 'revisada_en'],
      },
    },
  })
  listarIncidencias(@Req() solicitud: SolicitudAutenticada) {
    exigirRol(solicitud.user.rolActivo, 'administrador');
    return this.operaciones.listarIncidencias();
  }

  @Patch('incidencias/:id')
  @ApiOperation({
    summary: 'Revisar una incidencia pendiente',
    description:
      'Administración. Confirma o descarta una incidencia pendiente y registra las observaciones. Si ninguna fila cumple las condiciones, devuelve una lista vacía.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador de incidencia.',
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
        estado: { type: 'string', example: 'confirmada', enum: ['confirmada', 'descartada'] },
        observaciones: {
          type: 'string',
          example: 'Se revisó el informe del servicio.',
          minLength: 1,
          maxLength: 2000,
        },
      },
      required: ['estado', 'observaciones'],
    },
  })
  @ApiOkResponse({
    description: 'Filas revisadas (cero o una).',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '8' },
          estado: { type: 'string', example: 'confirmada' },
        },
        required: ['id', 'estado'],
      },
    },
  })
  @ApiBadRequestResponse({ description: 'Identificador o datos de entrada inválidos.' })
  revisarIncidencia(
    @Req() solicitud: SolicitudAutenticada, @Param('id') recursoId: string,
    @Body('estado') estado: unknown, @Body('observaciones') observaciones: unknown,
  ) {
    exigirRol(solicitud.user.rolActivo, 'administrador');
    return resultado(this.operaciones.revisarIncidencia(solicitud.user.sub, id(recursoId),
      opcion('confirmada', 'descartada')(estado), texto(2000)(observaciones)));
  }

  @Post('incidencias/:id/suspension')
  @ApiOperation({
    summary: 'Aplicar una suspensión por incidencia',
    description:
      'Administración. La incidencia debe estar confirmada. El sistema calcula los días según las reincidencias del trabajador.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador de incidencia.',
    schema: {
      type: 'string',
      pattern: '^[1-9][0-9]{0,18}$',
      example: '12',
      description: 'Entero positivo en texto, hasta 9223372036854775807.',
    },
  })
  @ApiCreatedResponse({
    description: 'Suspensión aplicada.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '8' },
        estado: { type: 'string', example: 'activa' },
        duracion_dias: { type: 'integer', example: 1 },
      },
      required: ['id', 'estado', 'duracion_dias'],
    },
  })
  @ApiBadRequestResponse({ description: 'Identificador inválido.' })
  @ApiConflictResponse({
    description: 'Incidencia no disponible, ya sancionada o duración fuera del límite.',
  })
  aplicarSuspension(@Req() solicitud: SolicitudAutenticada, @Param('id') recursoId: string) {
    exigirRol(solicitud.user.rolActivo, 'administrador');
    return resultado(this.operaciones.aplicarSuspension(solicitud.user.sub, id(recursoId)));
  }

  @Post('verificaciones/:id/apelaciones')
  @ApiOperation({
    summary: 'Apelar una verificación rechazada',
    description:
      'El trabajador titular puede presentar una apelación por solicitud de verificación rechazada.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador de solicitud de verificación.',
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
        motivo: {
          type: 'string',
          example: 'Solicito una nueva revisión de los antecedentes.',
          minLength: 1,
          maxLength: 2000,
        },
      },
      required: ['motivo'],
    },
  })
  @ApiCreatedResponse({
    description: 'Apelación presentada.',
    schema: {
      type: 'object',
      properties: { id: { type: 'string', example: '8' }, estado: { type: 'string', example: 'presentada' } },
      required: ['id', 'estado'],
    },
  })
  @ApiBadRequestResponse({ description: 'Identificador o datos de entrada inválidos.' })
  @ApiConflictResponse({ description: 'Verificación no disponible para apelar o apelación ya registrada.' })
  apelarVerificacion(@Req() solicitud: SolicitudAutenticada, @Param('id') recursoId: string, @Body() cuerpo: Record<string, unknown> | undefined) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    return resultado(this.operaciones.apelarVerificacion(solicitud.user.sub, id(recursoId), texto(2000)(cuerpo?.motivo)));
  }

  @Post('suspensiones/:id/apelaciones')
  @ApiOperation({
    summary: 'Apelar una suspensión',
    description:
      'El trabajador titular puede apelar una suspensión activa o programada cuyo período aún no haya terminado.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador de suspensión.',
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
        motivo: {
          type: 'string',
          example: 'Solicito una nueva revisión de los antecedentes.',
          minLength: 1,
          maxLength: 2000,
        },
      },
      required: ['motivo'],
    },
  })
  @ApiCreatedResponse({
    description: 'Apelación presentada.',
    schema: {
      type: 'object',
      properties: { id: { type: 'string', example: '8' }, estado: { type: 'string', example: 'presentada' } },
      required: ['id', 'estado'],
    },
  })
  @ApiBadRequestResponse({ description: 'Identificador o datos de entrada inválidos.' })
  @ApiConflictResponse({ description: 'Suspensión no disponible para apelar o apelación ya registrada.' })
  apelarSuspension(@Req() solicitud: SolicitudAutenticada, @Param('id') recursoId: string, @Body() cuerpo: Record<string, unknown> | undefined) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    return resultado(this.operaciones.apelarSuspension(solicitud.user.sub, id(recursoId), texto(2000)(cuerpo?.motivo)));
  }

  @Put('apelaciones/:id')
  @ApiOperation({
    summary: 'Resolver una apelación',
    description:
      'Administración. Resuelve una apelación presentada o en revisión. Al aceptarla se revoca la suspensión asociada o se reabre la verificación rechazada si el trabajador no tiene otra verificación abierta.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador de apelación.',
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
        estado: { type: 'string', example: 'aceptada', enum: ['aceptada', 'rechazada'] },
        decision: {
          type: 'string',
          example: 'Se acepta la evidencia aportada.',
          minLength: 1,
          maxLength: 2000,
        },
      },
      required: ['estado', 'decision'],
    },
  })
  @ApiOkResponse({
    description: 'Decisión registrada.',
    schema: {
      type: 'object',
      properties: { id: { type: 'string', example: '8' }, estado: { type: 'string', example: 'aceptada' } },
      required: ['id', 'estado'],
    },
  })
  @ApiBadRequestResponse({ description: 'Identificador o datos de entrada inválidos.' })
  @ApiConflictResponse({ description: 'La apelación no existe o ya fue resuelta.' })
  resolverApelacion(@Req() solicitud: SolicitudAutenticada, @Param('id') recursoId: string, @Body() cuerpo: Record<string, unknown> | undefined) {
    exigirRol(solicitud.user.rolActivo, 'administrador');
    return resultado(this.operaciones.resolverApelacion(solicitud.user.sub, id(recursoId), opcion('aceptada', 'rechazada')(cuerpo?.estado), texto(2000)(cuerpo?.decision)));
  }
}
