import { Delete, Controller, Req, UseGuards, Post, Put, Param, Body } from '@nestjs/common';
import {
  ApiBadRequestResponse, ApiBearerAuth, ApiBody, ApiConflictResponse, ApiCreatedResponse, ApiForbiddenResponse,
  ApiOkResponse, ApiOperation, ApiParam, ApiTags, ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { resultado, exigirRol, id, texto, opcion } from '../../shared/api/validacion';
import { OperacionesReclamosService } from '../services/operaciones.service';

@ApiTags('Reclamos')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Falta el token de acceso o ya venció.' })
@Controller('reclamos')
@UseGuards(AuthGuard)
export class OperacionesReclamosController {
  constructor(private readonly operaciones: OperacionesReclamosService) {}

  @Post('servicios/:id')
  @ApiOperation({
    summary: 'Presentar un reclamo sobre un servicio',
    description:
      'Rol activo: **cliente**. Presenta un reclamo sobre un servicio propio que ya esté `finalizado`, ' +
      'dentro de los **7 días** posteriores a su finalización. El reclamo nace en estado `pendiente` y queda ' +
      'registrado en su historial.',
  })
  @ApiParam({ name: 'id', description: 'Id del servicio reclamado.', example: '9' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['descripcion', 'tipo'],
      properties: {
        descripcion: { type: 'string', maxLength: 4000, example: 'La fuga volvió a aparecer a los dos días.' },
        tipo: { type: 'string', enum: ['tecnico', 'financiero', 'otro'], example: 'tecnico' },
      },
    },
  })
  @ApiCreatedResponse({
    description: 'Reclamo presentado.',
    schema: {
      type: 'object',
      properties: { id: { type: 'string', example: '4' }, estado: { type: 'string', example: 'pendiente' } },
    },
  })
  @ApiBadRequestResponse({ description: 'La descripción está vacía o supera los 4000 caracteres, o el tipo no es válido.' })
  @ApiForbiddenResponse({ description: 'El rol activo no es cliente.' })
  @ApiConflictResponse({
    description: 'El servicio no es suyo, no está finalizado o ya pasaron los 7 días para reclamar.',
  })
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
    description:
      'Rol activo: **administrador**. Cierra un reclamo que esté `pendiente` o `en_revision`, lo marca como ' +
      '`resuelto` o `rechazado`, guarda el resultado y deja constancia en el historial con el administrador que decidió.',
  })
  @ApiParam({ name: 'id', description: 'Id del reclamo.', example: '4' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['estado', 'resultado'],
      properties: {
        estado: { type: 'string', enum: ['resuelto', 'rechazado'], example: 'resuelto' },
        resultado: { type: 'string', maxLength: 4000, example: 'Se coordinó una nueva visita sin costo.' },
      },
    },
  })
  @ApiOkResponse({
    description: 'Reclamo resuelto.',
    schema: {
      type: 'object',
      properties: { id: { type: 'string', example: '4' }, estado: { type: 'string', example: 'resuelto' } },
    },
  })
  @ApiBadRequestResponse({ description: 'El estado no es resuelto/rechazado o el resultado está vacío o es demasiado largo.' })
  @ApiForbiddenResponse({ description: 'El rol activo no es administrador.' })
  @ApiConflictResponse({ description: 'El reclamo no existe o ya fue resuelto o rechazado.' })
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
    summary: 'Retirar un reclamo',
    description:
      'Rol activo: **cliente**. Retira un reclamo propio que todavía está `pendiente`. Queda en estado ' +
      '`rechazado` con el resultado "Retirado por el cliente"; no se borra, para conservar el historial.',
  })
  @ApiParam({ name: 'id', description: 'Id del reclamo.', example: '4' })
  @ApiOkResponse({
    description: 'Reclamo retirado.',
    schema: {
      type: 'object',
      properties: { id: { type: 'string', example: '4' }, estado: { type: 'string', example: 'rechazado' } },
    },
  })
  @ApiBadRequestResponse({ description: 'El id del reclamo no es válido.' })
  @ApiForbiddenResponse({ description: 'El rol activo no es cliente.' })
  @ApiConflictResponse({ description: 'El reclamo no es suyo o ya no está pendiente.' })
  retirar(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
  ) {
    exigirRol(solicitud.user.rolActivo, 'cliente');
    return resultado(this.operaciones.retirar(solicitud.user.sub, id(recursoId)));
  }
}
