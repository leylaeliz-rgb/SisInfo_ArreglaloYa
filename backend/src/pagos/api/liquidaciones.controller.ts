import {
  Body, Controller, ForbiddenException, Get, NotFoundException, Param, Put, Query, Req, UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { exigirRol, id as validarId, opcion, texto } from '../../shared/api/validacion';
import { LiquidacionInaccesible } from '../core/liquidaciones';
import { LiquidacionesService } from '../services/liquidaciones.service';

const estadoValido = opcion('pendiente', 'pagada');
const referenciaValida = texto(100);

@ApiTags('Liquidaciones')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Se requiere una sesión válida con token Bearer.' })
@ApiForbiddenResponse({ description: 'Se requiere el rol activo trabajador o administrador.' })
@Controller('liquidaciones')
@UseGuards(AuthGuard)
export class LiquidacionesController {
  constructor(private readonly liquidaciones: LiquidacionesService) {}

  /** El trabajador consulta sus propias liquidaciones. */
  @Get('me')
  @ApiOperation({
    summary: 'Listar mis liquidaciones',
    description: 'Requiere rol activo trabajador. Devuelve las liquidaciones propias, ordenadas de más reciente a más antigua.',
  })
  @ApiQuery({
    name: 'estado',
    required: false,
    description: 'Filtrar por estado de liquidación.',
    schema: { type: 'string', enum: ['pendiente', 'pagada'], example: 'pendiente' },
  })
  @ApiOkResponse({
    description: 'Liquidaciones del trabajador.',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '5' },
          servicio_id: { type: 'string', example: '9' },
          trabajador_id: { type: 'string', example: '8' },
          moneda: { type: 'string', example: 'BOB' },
          precio_final: { type: 'string', example: '500.00' },
          anticipo_cobrado: { type: 'string', example: '125.00' },
          porcentaje_comision: { type: 'string', example: '5.00' },
          monto_comision: { type: 'string', example: '25.00' },
          monto_transferir: { type: 'string', example: '100.00' },
          estado: { type: 'string', enum: ['pendiente', 'pagada'], example: 'pendiente' },
          referencia_transferencia: { type: 'string', nullable: true, example: null },
          pagada_por: { type: 'string', nullable: true, example: null },
          pagada_en: { type: 'string', format: 'date-time', nullable: true, example: null },
          creada_en: { type: 'string', format: 'date-time', example: '2026-12-12T18:00:00.000Z' },
        },
        required: ['id', 'servicio_id', 'trabajador_id', 'moneda', 'precio_final', 'anticipo_cobrado', 'porcentaje_comision', 'monto_comision', 'monto_transferir', 'estado', 'referencia_transferencia', 'pagada_por', 'pagada_en', 'creada_en'],
      },
    },
  })
  @ApiBadRequestResponse({ description: 'El estado de liquidación no es válido.' })
  misLiquidaciones(@Req() solicitud: SolicitudAutenticada, @Query('estado') estado?: string) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    return this.liquidaciones.delTrabajador(solicitud.user.sub, estado === undefined ? undefined : estadoValido(estado));
  }

  /** Administración consulta todas las liquidaciones, con filtro opcional por estado. */
  @Get()
  @ApiOperation({
    summary: 'Listar todas las liquidaciones',
    description: 'Requiere rol activo administrador. Devuelve hasta 200 liquidaciones, con filtro opcional por estado.',
  })
  @ApiQuery({
    name: 'estado',
    required: false,
    description: 'Filtrar por estado de liquidación.',
    schema: { type: 'string', enum: ['pendiente', 'pagada'], example: 'pagada' },
  })
  @ApiOkResponse({
    description: 'Liquidaciones ordenadas de más reciente a más antigua.',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '5' },
          servicio_id: { type: 'string', example: '9' },
          trabajador_id: { type: 'string', example: '8' },
          moneda: { type: 'string', example: 'BOB' },
          precio_final: { type: 'string', example: '500.00' },
          anticipo_cobrado: { type: 'string', example: '125.00' },
          porcentaje_comision: { type: 'string', example: '5.00' },
          monto_comision: { type: 'string', example: '25.00' },
          monto_transferir: { type: 'string', example: '100.00' },
          estado: { type: 'string', enum: ['pendiente', 'pagada'], example: 'pagada' },
          referencia_transferencia: { type: 'string', nullable: true, example: 'TRF-2026-001' },
          pagada_por: { type: 'string', nullable: true, example: '2' },
          pagada_en: { type: 'string', format: 'date-time', nullable: true, example: '2026-12-12T18:00:00.000Z' },
          creada_en: { type: 'string', format: 'date-time', example: '2026-12-10T18:00:00.000Z' },
        },
        required: ['id', 'servicio_id', 'trabajador_id', 'moneda', 'precio_final', 'anticipo_cobrado', 'porcentaje_comision', 'monto_comision', 'monto_transferir', 'estado', 'referencia_transferencia', 'pagada_por', 'pagada_en', 'creada_en'],
      },
    },
  })
  @ApiBadRequestResponse({ description: 'El estado de liquidación no es válido.' })
  todas(@Req() solicitud: SolicitudAutenticada, @Query('estado') estado?: string) {
    exigirRol(solicitud.user.rolActivo, 'administrador');
    return this.liquidaciones.todas(estado === undefined ? undefined : estadoValido(estado));
  }

  /** Detalle: el trabajador solo ve las suyas; administración ve cualquiera. */
  @Get(':id')
  @ApiOperation({
    summary: 'Consultar una liquidación',
    description: 'El trabajador solo puede consultar sus propias liquidaciones; administración puede consultar cualquiera.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador de liquidación.',
    schema: { type: 'string', pattern: '^[1-9][0-9]{0,18}$', example: '5' },
  })
  @ApiOkResponse({
    description: 'Detalle de la liquidación.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '5' },
        servicio_id: { type: 'string', example: '9' },
        trabajador_id: { type: 'string', example: '8' },
        moneda: { type: 'string', example: 'BOB' },
        precio_final: { type: 'string', example: '500.00' },
        anticipo_cobrado: { type: 'string', example: '125.00' },
        porcentaje_comision: { type: 'string', example: '5.00' },
        monto_comision: { type: 'string', example: '25.00' },
        monto_transferir: { type: 'string', example: '100.00' },
        estado: { type: 'string', enum: ['pendiente', 'pagada'], example: 'pendiente' },
        referencia_transferencia: { type: 'string', nullable: true, example: null },
        pagada_por: { type: 'string', nullable: true, example: null },
        pagada_en: { type: 'string', format: 'date-time', nullable: true, example: null },
        creada_en: { type: 'string', format: 'date-time', example: '2026-12-12T18:00:00.000Z' },
      },
      required: ['id', 'servicio_id', 'trabajador_id', 'moneda', 'precio_final', 'anticipo_cobrado', 'porcentaje_comision', 'monto_comision', 'monto_transferir', 'estado', 'referencia_transferencia', 'pagada_por', 'pagada_en', 'creada_en'],
    },
  })
  @ApiBadRequestResponse({ description: 'El identificador de liquidación no es válido.' })
  @ApiNotFoundResponse({ description: 'Liquidación no encontrada o no accesible para esta cuenta.' })
  async obtener(@Req() solicitud: SolicitudAutenticada, @Param('id') id: string) {
    validarId(id);
    const rol = solicitud.user.rolActivo;
    if (rol !== 'trabajador' && rol !== 'administrador') {
      throw new ForbiddenException('Activa el rol trabajador o administrador.');
    }
    try {
      return await this.liquidaciones.obtener(id, rol === 'trabajador' ? solicitud.user.sub : undefined);
    } catch (error) {
      if (error instanceof LiquidacionInaccesible) throw new NotFoundException(error.message);
      throw error;
    }
  }

  /** Solo administración registra la referencia de la transferencia. Repetirlo conserva la primera. */
  @Put(':id/transferencia')
  @ApiOperation({
    summary: 'Registrar una transferencia de liquidación',
    description: 'Requiere rol activo administrador. Marca como pagada una liquidación pendiente; repetir la operación conserva la referencia original.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador de liquidación.',
    schema: { type: 'string', pattern: '^[1-9][0-9]{0,18}$', example: '5' },
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { referencia: { type: 'string', example: 'TRF-2026-001', minLength: 1, maxLength: 100 } },
      required: ['referencia'],
    },
  })
  @ApiOkResponse({
    description: 'Liquidación pagada con la referencia registrada.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '5' },
        servicio_id: { type: 'string', example: '9' },
        trabajador_id: { type: 'string', example: '8' },
        moneda: { type: 'string', example: 'BOB' },
        precio_final: { type: 'string', example: '500.00' },
        anticipo_cobrado: { type: 'string', example: '125.00' },
        porcentaje_comision: { type: 'string', example: '5.00' },
        monto_comision: { type: 'string', example: '25.00' },
        monto_transferir: { type: 'string', example: '100.00' },
        estado: { type: 'string', enum: ['pagada'], example: 'pagada' },
        referencia_transferencia: { type: 'string', example: 'TRF-2026-001' },
        pagada_por: { type: 'string', example: '2' },
        pagada_en: { type: 'string', format: 'date-time', example: '2026-12-12T18:00:00.000Z' },
        creada_en: { type: 'string', format: 'date-time', example: '2026-12-10T18:00:00.000Z' },
      },
      required: ['id', 'servicio_id', 'trabajador_id', 'moneda', 'precio_final', 'anticipo_cobrado', 'porcentaje_comision', 'monto_comision', 'monto_transferir', 'estado', 'referencia_transferencia', 'pagada_por', 'pagada_en', 'creada_en'],
    },
  })
  @ApiBadRequestResponse({ description: 'El identificador o la referencia de transferencia no son válidos.' })
  @ApiNotFoundResponse({ description: 'Liquidación no encontrada.' })
  async registrarTransferencia(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') id: string,
    @Body() cuerpo: Record<string, unknown> | undefined,
  ) {
    exigirRol(solicitud.user.rolActivo, 'administrador');
    validarId(id);
    const referencia = referenciaValida(cuerpo?.referencia);
    try {
      return await this.liquidaciones.registrarTransferencia(id, referencia, solicitud.user.sub);
    } catch (error) {
      if (error instanceof LiquidacionInaccesible) throw new NotFoundException(error.message);
      throw error;
    }
  }
}
