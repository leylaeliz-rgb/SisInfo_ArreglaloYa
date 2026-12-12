import { Patch, Controller, Req, UseGuards, Post, Put, Param, Body } from '@nestjs/common';
import {
  ApiBadRequestResponse, ApiBearerAuth, ApiBody, ApiConflictResponse, ApiCreatedResponse, ApiForbiddenResponse,
  ApiOkResponse, ApiOperation, ApiParam, ApiTags, ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { resultado, exigirRol, id, importe, booleano, texto } from '../../shared/api/validacion';
import { OperacionesCotizacionesService } from '../services/operaciones.service';

@ApiTags('Cotizaciones')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Falta el token de acceso o ya venció.' })
@ApiForbiddenResponse({ description: 'El rol activo no es trabajador. Cambia de rol con PATCH /auth/active-role.' })
@Controller('cotizaciones')
@UseGuards(AuthGuard)
export class OperacionesCotizacionesController {
  constructor(private readonly operaciones: OperacionesCotizacionesService) {}

  @Post('solicitudes/:id')
  @ApiOperation({
    summary: 'Enviar una cotización a una solicitud',
    description:
      'Rol activo: **trabajador**. Envía una cotización a una solicitud publicada.\n\n' +
      'El trabajador debe estar aprobado y disponible, cubrir la categoría y la zona de la solicitud, no tener una pausa ' +
      'ni una suspensión vigente, y no tener ya una cotización enviada para esa misma solicitud. Si la solicitud es directa, ' +
      'solo puede cotizar el trabajador destinatario.\n\n' +
      'El costo de transporte solo se admite si la cotización requiere visita.\n\n' +
      '**Total estimado** = mano de obra × (1 + recargo de urgencia %) + materiales + transporte, redondeado a 2 decimales.',
  })
  @ApiParam({ name: 'id', description: 'Id de la solicitud de servicio.', example: '12' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['manoObra', 'materiales', 'transporte', 'requiereVisita'],
      properties: {
        manoObra: { type: 'string', example: '150.00', description: 'Importe como texto, hasta 8 enteros y 2 decimales.' },
        materiales: { type: 'string', example: '0', description: 'Importe como texto. Usa "0" si no hay materiales.' },
        transporte: { type: 'string', example: '0', description: 'Importe como texto. Solo distinto de "0" si requiereVisita es true.' },
        requiereVisita: { type: 'boolean', example: false },
      },
    },
  })
  @ApiCreatedResponse({
    description: 'Cotización enviada.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '5' },
        estado: { type: 'string', example: 'enviada' },
        monto_estimado_total: { type: 'string', example: '150.00' },
      },
    },
  })
  @ApiBadRequestResponse({ description: 'Falta algún campo o un importe no es texto con hasta dos decimales.' })
  @ApiConflictResponse({
    description:
      'La operación no está disponible con los datos o el estado actual (solicitud cerrada, trabajador no habilitado, ' +
      'sin la categoría o zona, o ya existe una cotización enviada).',
  })
  enviar(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
    @Body() cuerpo: Record<string, unknown> | undefined,
  ) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    return resultado(this.operaciones.enviar(
      solicitud.user.sub,
      id(recursoId),
      importe(cuerpo?.manoObra),
      importe(cuerpo?.materiales),
      importe(cuerpo?.transporte),
      booleano(cuerpo?.requiereVisita),
    ));
  }

  @Put(':id/retiro')
  @ApiOperation({
    summary: 'Retirar una cotización enviada',
    description:
      'Rol activo: **trabajador**. Retira una cotización propia que todavía está en estado `enviada`. ' +
      'Pasa a `retirada` y ya no puede ser elegida por el cliente.',
  })
  @ApiParam({ name: 'id', description: 'Id de la cotización.', example: '5' })
  @ApiOkResponse({
    description: 'Cotización retirada.',
    schema: {
      type: 'object',
      properties: { id: { type: 'string', example: '5' }, estado: { type: 'string', example: 'retirada' } },
    },
  })
  @ApiBadRequestResponse({ description: 'El id de la cotización no es válido.' })
  @ApiConflictResponse({ description: 'No es una cotización suya o ya no está en estado enviada.' })
  retirar(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
  ) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    return resultado(this.operaciones.retirar(
      solicitud.user.sub,
      id(recursoId),
    ));
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Editar las condiciones de una cotización',
    description:
      'Rol activo: **trabajador**. Cambia el texto de condiciones de una cotización propia en estado `enviada`, ' +
      'mientras la solicitud siga abierta (publicada o recibiendo ofertas). No modifica los importes.',
  })
  @ApiParam({ name: 'id', description: 'Id de la cotización.', example: '5' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['condiciones'],
      properties: {
        condiciones: { type: 'string', maxLength: 2000, example: 'Incluye revisión de la instalación. Garantía de 30 días.' },
      },
    },
  })
  @ApiOkResponse({
    description: 'Condiciones actualizadas.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '5' },
        estado: { type: 'string', example: 'enviada' },
        condiciones: { type: 'string', example: 'Incluye revisión de la instalación. Garantía de 30 días.' },
      },
    },
  })
  @ApiBadRequestResponse({ description: 'Las condiciones están vacías o superan los 2000 caracteres.' })
  @ApiConflictResponse({ description: 'No es una cotización suya, ya no está enviada o la solicitud se cerró.' })
  editarCondiciones(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
    @Body('condiciones') condiciones: unknown,
  ) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    return resultado(this.operaciones.editarCondiciones(solicitud.user.sub, id(recursoId), texto(2000)(condiciones)));
  }
}
