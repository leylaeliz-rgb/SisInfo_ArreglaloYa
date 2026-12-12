import { Delete, Controller, Req, UseGuards, Post, Put, Param, Body } from '@nestjs/common';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { resultado, exigirRol, id, opcion, texto } from '../../shared/api/validacion';
import { OperacionesVerificacionesService } from '../services/operaciones.service';
import { ApiBearerAuth, ApiTags, ApiOperation, ApiParam, ApiBody, ApiOkResponse, ApiCreatedResponse, ApiBadRequestResponse, ApiUnauthorizedResponse, ApiForbiddenResponse, ApiNotFoundResponse, ApiConflictResponse } from '@nestjs/swagger';

@ApiTags('Verificaciones')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token ausente, inválido o vencido.' })
@Controller('verificaciones')
@UseGuards(AuthGuard)
export class OperacionesVerificacionesController {
  constructor(private readonly operaciones: OperacionesVerificacionesService) {}

  @ApiOperation({ summary: 'Solicitar verificación como trabajador', description: 'Requiere rol activo trabajador.' })
  @ApiCreatedResponse({ description: 'Solicitud de verificación registrada.' })
  @ApiBadRequestResponse({ description: 'No se puede solicitar la verificación con los datos actuales.' })
  @ApiForbiddenResponse({ description: 'Se requiere el rol trabajador.' })
  @ApiConflictResponse({ description: 'Ya existe una solicitud incompatible con esta operación.' })
  @Post()
  solicitar(
    @Req() solicitud: SolicitudAutenticada,
  ) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    return resultado(this.operaciones.solicitar(
      solicitud.user.sub,
    ));
  }

  @ApiOperation({ summary: 'Registrar una decisión administrativa de verificación', description: 'Requiere rol activo administrador.' })
  @ApiParam({ name: 'id', description: 'Identificador del expediente', type: Number })
  @ApiBody({ schema: { type: 'object', required: ['estado', 'motivo'], properties: { estado: { type: 'string', enum: ['aprobada', 'rechazada', 'requiere_informacion'] }, motivo: { type: 'string', maxLength: 1000 } } } })
  @ApiOkResponse({ description: 'Decisión registrada.' })
  @ApiBadRequestResponse({ description: 'Estado, motivo o identificador no válido.' })
  @ApiForbiddenResponse({ description: 'Se requiere el rol administrador.' })
  @ApiNotFoundResponse({ description: 'Expediente no encontrado.' })
  @ApiConflictResponse({ description: 'No se puede decidir en el estado actual.' })
  @Put(':id/decision')
  decidir(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
    @Body() cuerpo: Record<string, unknown> | undefined,
  ) {
    exigirRol(solicitud.user.rolActivo, 'administrador');
    return resultado(this.operaciones.decidir(
      solicitud.user.sub,
      id(recursoId),
      opcion('aprobada', 'rechazada', 'requiere_informacion')(cuerpo?.estado),
      texto(1000)(cuerpo?.motivo),
    ));
  }

  @ApiOperation({ summary: 'Retirar una solicitud de verificación pendiente', description: 'Requiere rol activo trabajador.' })
  @ApiParam({ name: 'id', description: 'Identificador del expediente', type: Number })
  @ApiOkResponse({ description: 'Solicitud retirada.' })
  @ApiBadRequestResponse({ description: 'Identificador no válido.' })
  @ApiForbiddenResponse({ description: 'Se requiere rol trabajador o la solicitud no pertenece a la cuenta.' })
  @ApiNotFoundResponse({ description: 'Expediente no encontrado.' })
  @ApiConflictResponse({ description: 'La solicitud ya tiene documentos, revisiones o apelaciones y no puede retirarse.' })
  @Delete(':id')
  retirarSolicitud(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
  ) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    return resultado(this.operaciones.retirarSolicitud(solicitud.user.sub, id(recursoId)));
  }

  @ApiOperation({ summary: 'Registrar la revisión de un criterio', description: 'Requiere rol activo administrador.' })
  @ApiParam({ name: 'id', description: 'Identificador del expediente', type: Number })
  @ApiBody({ schema: { type: 'object', required: ['criterio', 'estado'], properties: { criterio: { type: 'string', enum: ['identidad', 'antecedentes', 'habilidades', 'reputacion'] }, estado: { type: 'string', enum: ['aprobado', 'rechazado', 'requiere_informacion'] }, observaciones: { type: 'string', maxLength: 2000 } } } })
  @ApiOkResponse({ description: 'Criterio revisado.' })
  @ApiBadRequestResponse({ description: 'Criterio, estado o identificador no válido.' })
  @ApiForbiddenResponse({ description: 'Se requiere el rol administrador.' })
  @ApiNotFoundResponse({ description: 'Expediente no encontrado.' })
  @ApiConflictResponse({ description: 'No se puede revisar el criterio en el estado actual.' })
  @Put(':id/criterios')
  registrarCriterio(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
    @Body() cuerpo: Record<string, unknown> | undefined,
  ) {
    exigirRol(solicitud.user.rolActivo, 'administrador');
    return resultado(this.operaciones.registrarCriterio(
      solicitud.user.sub,
      id(recursoId),
      opcion('identidad', 'antecedentes', 'habilidades', 'reputacion')(cuerpo?.criterio),
      opcion('aprobado', 'rechazado', 'requiere_informacion')(cuerpo?.estado),
      texto(2000)(cuerpo?.observaciones),
    ));
  }
}
