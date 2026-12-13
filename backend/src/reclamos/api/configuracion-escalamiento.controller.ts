
import {
  Body,
  Controller,
  Get,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { AuthGuard } from '../../auth/api/auth.guard';

import type {
  SolicitudAutenticada,
} from '../../auth/api/auth.guard';

import {
  resultado,
  exigirRol,
  entero,
} from '../../shared/api/validacion';

import {
  ConfiguracionEscalamientoService,
} from '../services/configuracion-escalamiento.service';

@ApiTags('Reclamos')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Se requiere una sesión válida con token Bearer.' })
@ApiForbiddenResponse({ description: 'Se requiere el rol activo administrador.' })
@Controller('reclamos')
@UseGuards(AuthGuard)
export class ConfiguracionEscalamientoController {

  constructor(
    private readonly configuracion:
      ConfiguracionEscalamientoService
  ) {}

  @Get('configuracion-escalamiento')
  @ApiOperation({
    summary: 'Consultar la configuración de escalamiento',
    description: 'Requiere rol activo administrador. Devuelve el plazo de atención vigente y los datos de su última actualización.',
  })
  @ApiOkResponse({
    description: 'Configuración de escalamiento actual.',
    schema: {
      type: 'object',
      properties: {
        plazoAtencionHoras: { type: 'integer', minimum: 1, maximum: 720, example: 48 },
        actualizadoEn: { type: 'string', format: 'date-time', example: '2026-12-12T18:00:00.000Z' },
        actualizadoPor: { type: 'string', nullable: true, example: '1' },
      },
      required: ['plazoAtencionHoras', 'actualizadoEn', 'actualizadoPor'],
    },
  })
  @ApiConflictResponse({ description: 'No se encontró la configuración de escalamiento.' })
  obtener(
    @Req() solicitud: SolicitudAutenticada
  ) {

    exigirRol(
      solicitud.user.rolActivo,
      'administrador'
    );

    return resultado(
      this.configuracion.obtener()
    );
  }

  @Put('configuracion-escalamiento')
  @ApiOperation({
    summary: 'Actualizar el plazo de atención para escalar reclamos',
    description: 'Requiere rol activo administrador. El valor debe estar entre 1 y 720 horas; si no cambia, se conserva la fecha de actualización.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        plazoAtencionHoras: { type: 'integer', minimum: 1, maximum: 720, example: 48 },
      },
      required: ['plazoAtencionHoras'],
    },
  })
  @ApiOkResponse({
    description: 'Configuración actualizada.',
    schema: {
      type: 'object',
      properties: {
        plazoAtencionHoras: { type: 'integer', minimum: 1, maximum: 720, example: 48 },
        actualizadoEn: { type: 'string', format: 'date-time', example: '2026-12-12T18:00:00.000Z' },
        actualizadoPor: { type: 'string', example: '1' },
      },
      required: ['plazoAtencionHoras', 'actualizadoEn', 'actualizadoPor'],
    },
  })
  @ApiBadRequestResponse({ description: 'El plazo debe ser un entero entre 1 y 720 horas.' })
  @ApiConflictResponse({ description: 'No se encontró la configuración de escalamiento.' })
  actualizar(
    @Req() solicitud: SolicitudAutenticada,

    @Body() cuerpo:
      Record<string, unknown> | undefined
  ) {

    exigirRol(
      solicitud.user.rolActivo,
      'administrador'
    );

    const plazoHoras = entero(1, 720)(
      cuerpo?.plazoAtencionHoras
    );

    return resultado(
      this.configuracion.actualizar(
        solicitud.user.sub,
        plazoHoras
      )
    );
  }

}
