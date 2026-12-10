import { Delete, Controller, Req, UseGuards, Post, Put, Param, Body, Get } from '@nestjs/common';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { resultado, exigirRol, id, importe, fechaFutura, texto } from '../../shared/api/validacion';
import { OperacionesServiciosService } from '../services/operaciones.service';
import { ApiBearerAuth, ApiTags, ApiOperation, ApiParam, ApiBody, ApiOkResponse, ApiCreatedResponse, ApiBadRequestResponse, ApiUnauthorizedResponse, ApiForbiddenResponse, ApiNotFoundResponse, ApiConflictResponse } from '@nestjs/swagger';

@ApiTags('Servicios')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token ausente, inválido o vencido.' })
@Controller('servicios')
@UseGuards(AuthGuard)
export class OperacionesServiciosController {
  constructor(private readonly operaciones: OperacionesServiciosService) {}

  @ApiOperation({ summary: 'Contratar una cotización seleccionada', description: 'Requiere rol activo cliente.' })
  @ApiParam({ name: 'id', description: 'Identificador de la cotización', type: Number })
  @ApiCreatedResponse({ description: 'Servicio contratado.' })
  @ApiBadRequestResponse({ description: 'Identificador o estado no válido.' })
  @ApiForbiddenResponse({ description: 'Se requiere el rol cliente.' })
  @ApiNotFoundResponse({ description: 'Cotización no encontrada o no disponible.' })
  @ApiConflictResponse({ description: 'La operación no está disponible en el estado actual.' })
  @Post('cotizaciones/:id')
  contratar(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
  ) {
    exigirRol(solicitud.user.rolActivo, 'cliente');
    return resultado(this.operaciones.contratar(
      solicitud.user.sub,
      id(recursoId),
    ));
  }

  @ApiOperation({ summary: 'Registrar la finalización del servicio', description: 'Requiere rol activo trabajador.' })
  @ApiParam({ name: 'id', description: 'Identificador del servicio', type: Number })
  @ApiOkResponse({ description: 'Servicio marcado como finalizado.' })
  @ApiBadRequestResponse({ description: 'Identificador o estado no válido.' })
  @ApiForbiddenResponse({ description: 'Se requiere el rol trabajador.' })
  @ApiNotFoundResponse({ description: 'Servicio no encontrado o no asignado.' })
  @ApiConflictResponse({ description: 'No se puede finalizar en el estado actual.' })
  @Put(':id/finalizacion')
  finalizar(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
  ) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    return resultado(this.operaciones.finalizar(
      solicitud.user.sub,
      id(recursoId),
    ));
  }

  @ApiOperation({ summary: 'Proponer el precio definitivo del servicio', description: 'Requiere rol activo trabajador.' })
  @ApiParam({ name: 'id', description: 'Identificador del servicio', type: Number })
  @ApiBody({ schema: { type: 'object', required: ['manoObra', 'materiales', 'transporte'], properties: { manoObra: { type: 'number', minimum: 0 }, materiales: { type: 'number', minimum: 0 }, transporte: { type: 'number', minimum: 0 } } } })
  @ApiCreatedResponse({ description: 'Propuesta de precio registrada.' })
  @ApiBadRequestResponse({ description: 'Importes o estado no válidos.' })
  @ApiForbiddenResponse({ description: 'Se requiere el rol trabajador.' })
  @ApiNotFoundResponse({ description: 'Servicio no encontrado o no asignado.' })
  @ApiConflictResponse({ description: 'No se puede proponer precio en el estado actual.' })
  @Post(':id/precios')
  proponerPrecio(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
    @Body() cuerpo: Record<string, unknown> | undefined,
  ) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    return resultado(this.operaciones.proponerPrecio(
      solicitud.user.sub, id(recursoId), importe(cuerpo?.manoObra),
      importe(cuerpo?.materiales), importe(cuerpo?.transporte),
    ));
  }

  @ApiOperation({ summary: 'Aceptar una propuesta de precio', description: 'Requiere rol activo cliente.' })
  @ApiParam({ name: 'id', description: 'Identificador del servicio', type: Number })
  @ApiParam({ name: 'propuestaId', description: 'Identificador de la propuesta', type: Number })
  @ApiOkResponse({ description: 'Propuesta aceptada.' })
  @ApiBadRequestResponse({ description: 'Identificadores no válidos.' })
  @ApiForbiddenResponse({ description: 'Se requiere el rol cliente.' })
  @ApiNotFoundResponse({ description: 'Servicio o propuesta no encontrados.' })
  @ApiConflictResponse({ description: 'La propuesta no puede aceptarse en el estado actual.' })
  @Put(':id/precios/:propuestaId/aceptacion')
  aceptarPrecio(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
    @Param('propuestaId') propuestaId: string,
  ) {
    exigirRol(solicitud.user.rolActivo, 'cliente');
    return resultado(this.operaciones.aceptarPrecio(solicitud.user.sub, id(recursoId), id(propuestaId)));
  }

  @ApiOperation({ summary: 'Iniciar un servicio con anticipo confirmado', description: 'Requiere rol activo trabajador.' })
  @ApiParam({ name: 'id', description: 'Identificador del servicio', type: Number })
  @ApiOkResponse({ description: 'Servicio iniciado.' })
  @ApiBadRequestResponse({ description: 'Identificador o estado no válido.' })
  @ApiForbiddenResponse({ description: 'Se requiere el rol trabajador.' })
  @ApiNotFoundResponse({ description: 'Servicio no encontrado o no asignado.' })
  @ApiConflictResponse({ description: 'El anticipo no está confirmado o el estado impide iniciar.' })
  @Put(':id/inicio')
  iniciar(
  @Put(':id/inicio')
  iniciar(@Req() solicitud: SolicitudAutenticada, @Param('id') recursoId: string) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    return resultado(this.operaciones.iniciar(solicitud.user.sub, id(recursoId)));
  }

  @ApiOperation({ summary: 'Cancelar un servicio antes de iniciarlo', description: 'Requiere rol activo cliente.' })
  @ApiParam({ name: 'id', description: 'Identificador del servicio', type: Number })
  @ApiOkResponse({ description: 'Servicio cancelado.' })
  @ApiBadRequestResponse({ description: 'Identificador o estado no válido.' })
  @ApiForbiddenResponse({ description: 'Se requiere el rol cliente.' })
  @ApiNotFoundResponse({ description: 'Servicio no encontrado.' })
  @ApiConflictResponse({ description: 'No se puede cancelar en el estado actual.' })
  @Delete(':id')
  cancelarAntesDeIniciar(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
  ) {
    exigirRol(solicitud.user.rolActivo, 'cliente');
    return resultado(this.operaciones.cancelarAntesDeIniciar(solicitud.user.sub, id(recursoId)));
  }

  @ApiOperation({ summary: 'Agendar una visita para el servicio', description: 'Requiere rol activo cliente.' })
  @ApiParam({ name: 'id', description: 'Identificador del servicio', type: Number })
  @ApiBody({ schema: { type: 'object', required: ['fecha'], properties: { fecha: { type: 'string', format: 'date-time', example: '2026-12-15T15:00:00.000Z' } } } })
  @ApiOkResponse({ description: 'Visita agendada.' })
  @ApiBadRequestResponse({ description: 'Fecha u horario no válido.' })
  @ApiForbiddenResponse({ description: 'Se requiere el rol cliente.' })
  @ApiNotFoundResponse({ description: 'Servicio no encontrado.' })
  @ApiConflictResponse({ description: 'No se puede agendar en el estado actual.' })
  @Put(':id/visita')
  agendar(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
    @Body() cuerpo: Record<string, unknown> | undefined,
  ) {
    exigirRol(solicitud.user.rolActivo, 'cliente');
    return resultado(this.operaciones.agendar(
      solicitud.user.sub,
      id(recursoId),
      fechaFutura(cuerpo?.fecha),
    ));
  }

  @ApiOperation({ summary: 'Obtener el contacto de la contraparte del servicio' })
  @ApiParam({ name: 'id', description: 'Identificador del servicio', type: Number })
  @ApiOkResponse({ description: 'Datos de contacto disponibles según el estado y la participación del usuario.' })
  @ApiBadRequestResponse({ description: 'Identificador no válido.' })
  @ApiNotFoundResponse({ description: 'Servicio no encontrado o el usuario no participa.' })
  @ApiConflictResponse({ description: 'El contacto no está disponible en el estado actual.' })
  @Get(':id/contacto')
  contacto(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
  ) {
    return resultado(this.operaciones.contacto(
      solicitud.user.sub,
      id(recursoId),
    ));
  }

  @ApiOperation({ summary: 'Rechazar una propuesta de precio', description: 'Requiere rol activo cliente.' })
  @ApiParam({ name: 'id', description: 'Identificador del servicio', type: Number })
  @ApiParam({ name: 'propuestaId', description: 'Identificador de la propuesta', type: Number })
  @ApiOkResponse({ description: 'Propuesta rechazada.' })
  @ApiBadRequestResponse({ description: 'Identificadores no válidos.' })
  @ApiForbiddenResponse({ description: 'Se requiere el rol cliente.' })
  @ApiNotFoundResponse({ description: 'Servicio o propuesta no encontrados.' })
  @ApiConflictResponse({ description: 'La propuesta no puede rechazarse en el estado actual.' })
  @Put(':id/precios/:propuestaId/rechazo')
  rechazarPrecio(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
    @Param('propuestaId') propuestaId: string,
  ) {
    exigirRol(solicitud.user.rolActivo, 'cliente');
    return resultado(this.operaciones.rechazarPrecio(
      solicitud.user.sub,
      id(recursoId),
      id(propuestaId),
    ));
  }

  @ApiOperation({ summary: 'Solicitar un incremento de precio justificado', description: 'Requiere rol activo trabajador.' })
  @ApiParam({ name: 'id', description: 'Identificador del servicio', type: Number })
  @ApiBody({ schema: { type: 'object', required: ['manoObra', 'materiales', 'justificacion'], properties: { manoObra: { type: 'number', minimum: 0 }, materiales: { type: 'number', minimum: 0 }, justificacion: { type: 'string', maxLength: 2000 } } } })
  @ApiCreatedResponse({ description: 'Solicitud de incremento creada.' })
  @ApiBadRequestResponse({ description: 'Importes o justificación no válidos.' })
  @ApiForbiddenResponse({ description: 'Se requiere el rol trabajador.' })
  @ApiNotFoundResponse({ description: 'Servicio no encontrado o no asignado.' })
  @ApiConflictResponse({ description: 'No se puede incrementar el precio en el estado actual.' })
  @Post(':id/incrementos')
  proponerIncremento(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
    @Body() cuerpo: Record<string, unknown> | undefined,
  ) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    return resultado(this.operaciones.proponerIncremento(
      solicitud.user.sub,
      id(recursoId),
      importe(cuerpo?.manoObra),
      importe(cuerpo?.materiales),
      texto(2000)(cuerpo?.justificacion),
    ));
  }

  @ApiOperation({ summary: 'Aceptar un incremento de precio', description: 'Requiere rol activo cliente.' })
  @ApiParam({ name: 'id', description: 'Identificador del servicio', type: Number })
  @ApiParam({ name: 'propuestaId', description: 'Identificador de la propuesta', type: Number })
  @ApiOkResponse({ description: 'Incremento aceptado y precio actualizado.' })
  @ApiBadRequestResponse({ description: 'Identificadores no válidos.' })
  @ApiForbiddenResponse({ description: 'Se requiere el rol cliente.' })
  @ApiNotFoundResponse({ description: 'Servicio o propuesta no encontrados.' })
  @ApiConflictResponse({ description: 'El incremento no puede aceptarse en el estado actual.' })
  @Put(':id/incrementos/:propuestaId/aceptacion')
  aceptarIncremento(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
    @Param('propuestaId') propuestaId: string,
  ) {
    exigirRol(solicitud.user.rolActivo, 'cliente');
    return resultado(this.operaciones.aceptarIncremento(
      solicitud.user.sub,
      id(recursoId),
      id(propuestaId),
    ));
  }

  @ApiOperation({ summary: 'Cancelar un servicio desde el rol trabajador', description: 'Requiere rol activo trabajador y un motivo de hasta 1000 caracteres.' })
  @ApiParam({ name: 'id', description: 'Identificador del servicio', type: Number })
  @ApiBody({ schema: { type: 'object', required: ['motivo'], properties: { motivo: { type: 'string', maxLength: 1000 } } } })
  @ApiOkResponse({ description: 'Cancelación registrada.' })
  @ApiBadRequestResponse({ description: 'Identificador o motivo no válido.' })
  @ApiForbiddenResponse({ description: 'Se requiere el rol trabajador.' })
  @ApiNotFoundResponse({ description: 'Servicio no encontrado o no asignado.' })
  @ApiConflictResponse({ description: 'No se puede cancelar en el estado actual.' })
  @Put(':id/cancelacion-trabajador')
  cancelarPorTrabajador(
    @Req() solicitud: SolicitudAutenticada, @Param('id') recursoId: string, @Body('motivo') motivo: unknown,
  ) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    return resultado(this.operaciones.cancelarPorTrabajador(solicitud.user.sub, id(recursoId), texto(1000)(motivo)));
  }
}
