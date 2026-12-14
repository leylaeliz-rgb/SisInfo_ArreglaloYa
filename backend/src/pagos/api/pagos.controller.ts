import {
  BadRequestException, Body, ConflictException, Controller, ForbiddenException,
  Get, NotFoundException, Param, Put, Req, UseGuards, Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { AccionPago, PagoNoPermitido, ServicioInaccesible } from '../core/operaciones-pago';
import { exigirRol, opcion } from '../../shared/api/validacion';
import { ConsultarPagosService } from '../services/consultar.service';
import { RegistrarPagoService } from '../services/registrar-pago.service';
import { AnticipoQrService } from '../services/anticipo-qr.service';

@ApiTags('Pagos')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Se requiere una sesión válida con token Bearer.' })
@ApiForbiddenResponse({ description: 'El rol activo no permite esta operación.' })
@Controller('pagos')
@UseGuards(AuthGuard)
export class PagosController {
  constructor(
    private readonly consulta: ConsultarPagosService,
    private readonly registro: RegistrarPagoService,
    private readonly anticipoQr: AnticipoQrService,
  ) {}

  @Get('anticipos/comprobantes-pendientes')
  @ApiOperation({
    summary: 'Listar comprobantes de anticipo pendientes de revisión',
    description: 'Requiere rol activo administrador.',
  })
  @ApiOkResponse({ description: 'Comprobantes pendientes de revisión administrativa.' })
  async listarComprobantesAnticipo(@Req() solicitud: SolicitudAutenticada) {
    exigirRol(solicitud.user.rolActivo, 'administrador');
    return this.anticipoQr.listarComprobantesPendientes();
  }

  @Put(':pagoId/anticipo/comprobantes/:comprobanteId/revision')
  @ApiOperation({
    summary: 'Revisar un comprobante de anticipo',
    description: 'Requiere rol activo administrador. Confirma el pago si recibió el anticipo; en caso contrario rechaza el comprobante y deja el anticipo sin confirmar.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        estado: { type: 'string', enum: ['recibido', 'no_recibido'] },
      },
      required: ['estado'],
    },
  })
  @ApiOkResponse({ description: 'Comprobante revisado.' })
  @ApiBadRequestResponse({ description: 'El identificador o estado no es válido.' })
  @ApiConflictResponse({ description: 'El comprobante ya fue revisado o el anticipo no está pendiente.' })
  async revisarComprobanteAnticipo(
    @Req() solicitud: SolicitudAutenticada,
    @Param('pagoId') pagoId: string,
    @Param('comprobanteId') comprobanteId: string,
    @Body('estado') estado: unknown,
  ) {
    exigirRol(solicitud.user.rolActivo, 'administrador');
    this.validarId(pagoId);
    this.validarId(comprobanteId);
    const decision = opcion('recibido', 'no_recibido')(estado);
    try {
      return await this.anticipoQr.revisarComprobante(
        pagoId,
        comprobanteId,
        solicitud.user.sub,
        decision === 'recibido',
      );
    } catch (error) {
      if (error instanceof PagoNoPermitido) {
        throw new ConflictException(error.message);
      }
      throw error;
    }
  }

@Post(':servicioId/anticipo/qr')
@ApiOperation({
  summary: 'Generar un QR para pagar el anticipo',
  description: 'Requiere rol activo cliente. Genera un QR por el 25 % del precio acordado y lo registra como anticipo pendiente.',
})
@ApiParam({
  name: 'servicioId',
  description: 'Identificador del servicio.',
  schema: { type: 'string', pattern: '^[1-9][0-9]{0,18}$', example: '9' },
})
@ApiCreatedResponse({
  description: 'QR de anticipo generado y registrado.',
  schema: {
    type: 'object',
    properties: {
      id: { type: 'string', example: '31' },
      servicio_id: { type: 'string', example: '9' },
      monto: { type: 'string', example: '125.00' },
      moneda: { type: 'string', example: 'BOB' },
      referencia_pasarela: { type: 'string', example: 'qr-ref-abc123' },
      qr_vence_en: { type: 'string', format: 'date-time', example: '2026-12-13T23:59:00.000Z' },
      estado: { type: 'string', enum: ['pendiente'], example: 'pendiente' },
      qr: { type: 'string', example: 'data:image/png;base64,...' },
      fecha_vencimiento: { type: 'string', format: 'date-time', example: '2026-12-13T23:59:00.000Z' },
    },
    required: ['id', 'servicio_id', 'monto', 'moneda', 'referencia_pasarela', 'qr_vence_en', 'estado', 'qr', 'fecha_vencimiento'],
  },
})
@ApiBadRequestResponse({ description: 'El identificador del servicio no es válido.' })
@ApiNotFoundResponse({ description: 'Servicio no encontrado o no perteneciente al cliente.' })
@ApiConflictResponse({ description: 'El estado del servicio no permite generar el anticipo o ya existe uno vigente.' })
async generarAnticipoQr(
  @Param('servicioId') servicioId: string,
  @Req() solicitud: SolicitudAutenticada,
) {
  this.validarId(servicioId);

  if (solicitud.user.rolActivo !== 'cliente') {
    throw new ForbiddenException(
      'Debes activar el rol cliente para generar un anticipo.',
    );
  }

  try {
    return await this.anticipoQr.generar(
      servicioId,
      solicitud.user.sub,
    );
  } catch (error) {
    if (error instanceof ServicioInaccesible) {
      throw new NotFoundException(error.message);
    }
    if (error instanceof PagoNoPermitido) {
      throw new ConflictException(error.message);
    }
    throw error;
  }
}

@Get(':servicioId/anticipo/qr')
@ApiOperation({
  summary: 'Consultar el estado del QR de anticipo',
  description: 'Requiere rol activo cliente. Consulta el estado actual del pago con la pasarela y actualiza el registro si fue confirmado o venció.',
})
@ApiParam({
  name: 'servicioId',
  description: 'Identificador del servicio.',
  schema: { type: 'string', pattern: '^[1-9][0-9]{0,18}$', example: '9' },
})
@ApiOkResponse({
  description: 'Estado del pago de anticipo.',
  schema: {
    type: 'object',
    properties: {
      pago_id: { type: 'string', example: '31' },
      servicio_id: { type: 'string', example: '9' },
      monto: { type: 'string', example: '125.00' },
      moneda: { type: 'string', example: 'BOB' },
      referencia: { type: 'string', example: 'qr-ref-abc123' },
      estado: { type: 'string', enum: ['pendiente', 'confirmado', 'vencido'], example: 'pendiente' },
      estado_pasarela: { type: 'string', enum: ['pendiente', 'confirmado', 'vencido', 'no_disponible'], example: 'pendiente' },
      fecha_vencimiento: { type: 'string', format: 'date-time', example: '2026-12-13T23:59:00.000Z' },
    },
    required: ['pago_id', 'servicio_id', 'monto', 'moneda', 'referencia', 'estado', 'estado_pasarela', 'fecha_vencimiento'],
  },
})
@ApiBadRequestResponse({ description: 'El identificador del servicio no es válido.' })
@ApiNotFoundResponse({ description: 'Servicio no encontrado o no perteneciente al cliente.' })
@ApiConflictResponse({ description: 'No existe un QR de anticipo o la pasarela rechazó el pago.' })
async consultarAnticipoQr(
  @Param('servicioId') servicioId: string,
  @Req() solicitud: SolicitudAutenticada,
) {
  this.validarId(servicioId);

  if (solicitud.user.rolActivo !== 'cliente') {
    throw new ForbiddenException(
      'Debes activar el rol cliente para consultar el anticipo.',
    );
  }

  try {
    return await this.anticipoQr.consultarEstado(
      servicioId,
      solicitud.user.sub,
    );
  } catch (error) {
    if (error instanceof ServicioInaccesible) {
      throw new NotFoundException(error.message);
    }
    if (error instanceof PagoNoPermitido) {
      throw new ConflictException(error.message);
    }
    throw error;
  }
}

  @Get('me')
  @ApiOperation({ summary: 'Listar mis pagos', description: 'Devuelve hasta 100 pagos de servicios en los que participa la cuenta autenticada.' })
  @ApiOkResponse({
    description: 'Pagos asociados a la cuenta, del más reciente al más antiguo.',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '31' },
          servicio_id: { type: 'string', example: '9' },
          tipo: { type: 'string', enum: ['anticipo', 'saldo'], example: 'anticipo' },
          monto: { type: 'string', example: '125.00' },
          moneda: { type: 'string', example: 'BOB' },
          metodo: { type: 'string', example: 'qr_pasarela' },
          estado: { type: 'string', example: 'pendiente' },
        },
        required: ['id', 'servicio_id', 'tipo', 'monto', 'moneda', 'metodo', 'estado'],
      },
    },
  })
  listar(@Req() solicitud: SolicitudAutenticada) {
    return this.consulta.listar(solicitud.user.sub);
  }
  @Get(':servicioId/resumen')
  @ApiOperation({ summary: 'Consultar el resumen de pagos de un servicio', description: 'Disponible para el cliente y el trabajador que participan en el servicio.' })
  @ApiParam({
    name: 'servicioId',
    description: 'Identificador del servicio.',
    schema: { type: 'string', pattern: '^[1-9][0-9]{0,18}$', example: '9' },
  })
  @ApiOkResponse({
    description: 'Totales y pagos registrados para el servicio.',
    schema: {
      type: 'object',
      properties: {
        servicio_id: { type: 'string', example: '9' },
        moneda: { type: 'string', example: 'BOB' },
        precio_acordado: { type: 'boolean', example: true },
        total: { type: 'string', example: '500.00' },
        pagado: { type: 'string', example: '125.00' },
        por_confirmar: { type: 'string', example: '0.00' },
        pendiente: { type: 'string', example: '375.00' },
        porcentaje_pagado: { type: 'number', example: 25 },
        liquidado: { type: 'boolean', example: false },
        excedido: { type: 'boolean', example: false },
        pagos: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string', example: '31' },
              tipo: { type: 'string', example: 'anticipo' },
              monto: { type: 'string', example: '125.00' },
              metodo: { type: 'string', example: 'qr_pasarela' },
              estado: { type: 'string', example: 'confirmado' },
            },
            required: ['id', 'tipo', 'monto', 'metodo', 'estado'],
          },
        },
      },
      required: ['servicio_id', 'moneda', 'precio_acordado', 'total', 'pagado', 'por_confirmar', 'pendiente', 'porcentaje_pagado', 'liquidado', 'excedido', 'pagos'],
    },
  })
  @ApiBadRequestResponse({ description: 'El identificador del servicio no es válido.' })
  @ApiNotFoundResponse({ description: 'Servicio no encontrado o el usuario no participa en él.' })
  async resumen(@Req() solicitud: SolicitudAutenticada, @Param('servicioId') id: string) {
    this.validarId(id);
    try {
      return await this.consulta.resumen(id, solicitud.user.sub);
    } catch (error) {
      if (error instanceof ServicioInaccesible) {
        throw new NotFoundException(error.message);
      }
      throw error;
    }
  }

  @Put(':servicioId/saldo')
  @ApiOperation({ summary: 'Reportar el pago del saldo', description: 'Requiere rol activo cliente. Registra el saldo pendiente e indica el método acordado.' })
  @ApiParam({
    name: 'servicioId',
    description: 'Identificador del servicio.',
    schema: { type: 'string', pattern: '^[1-9][0-9]{0,18}$', example: '9' },
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        metodo: { type: 'string', enum: ['efectivo', 'qr_acordado'], example: 'efectivo' },
        conforme: { type: 'boolean', example: true },
      },
      required: ['metodo', 'conforme'],
    },
  })
  @ApiOkResponse({
    description: 'Pago del saldo reportado.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '32' },
        servicio_id: { type: 'string', example: '9' },
        tipo: { type: 'string', enum: ['saldo'], example: 'saldo' },
        monto: { type: 'string', example: '375.00' },
        moneda: { type: 'string', example: 'BOB' },
        metodo: { type: 'string', example: 'efectivo' },
        estado: { type: 'string', enum: ['reportado'], example: 'reportado' },
      },
      required: ['id', 'servicio_id', 'tipo', 'monto', 'moneda', 'metodo', 'estado'],
    },
  })
  @ApiBadRequestResponse({ description: 'El identificador o los datos de pago no son válidos.' })
  @ApiNotFoundResponse({ description: 'Servicio no encontrado o no perteneciente al cliente.' })
  @ApiConflictResponse({ description: 'El estado del servicio o del anticipo no permite reportar el saldo.' })
  reportarSaldo(
    @Req() solicitud: SolicitudAutenticada,
    @Param('servicioId') id: string,
    @Body('metodo') metodo: unknown,
    @Body('conforme') conforme: unknown,
  ) {
    if (conforme !== true || (metodo !== 'efectivo' && metodo !== 'qr_acordado')) {
      throw new BadRequestException('Confirma la conformidad e indica efectivo o qr_acordado.');
    }
    return this.ejecutar(solicitud, id, { tipo: 'reportar-saldo', metodo });
  }

  @Put(':servicioId/saldo/recepcion')
  @ApiOperation({ summary: 'Confirmar la recepción del pago del saldo', description: 'Requiere rol activo trabajador y que el cliente ya haya reportado el pago.' })
  @ApiParam({
    name: 'servicioId',
    description: 'Identificador del servicio.',
    schema: { type: 'string', pattern: '^[1-9][0-9]{0,18}$', example: '9' },
  })
  @ApiOkResponse({
    description: 'Recepción del pago confirmada.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '32' },
        servicio_id: { type: 'string', example: '9' },
        tipo: { type: 'string', enum: ['saldo'], example: 'saldo' },
        monto: { type: 'string', example: '375.00' },
        moneda: { type: 'string', example: 'BOB' },
        metodo: { type: 'string', example: 'efectivo' },
        estado: { type: 'string', enum: ['confirmado'], example: 'confirmado' },
      },
      required: ['id', 'servicio_id', 'tipo', 'monto', 'moneda', 'metodo', 'estado'],
    },
  })
  @ApiBadRequestResponse({ description: 'El identificador del servicio no es válido.' })
  @ApiNotFoundResponse({ description: 'Servicio no encontrado o no asignado al trabajador.' })
  @ApiConflictResponse({ description: 'No se puede confirmar el pago en el estado actual o falta la confirmación del cliente.' })
  confirmarSaldo(@Req() solicitud: SolicitudAutenticada, @Param('servicioId') id: string) {
    return this.ejecutar(solicitud, id, { tipo: 'confirmar-saldo' });
  }

  @Put(':servicioId/anticipo/reversion')
  @ApiOperation({ summary: 'Revertir un anticipo simulado', description: 'Requiere rol activo administrador. Solo permite revertir anticipos simulados de servicios cancelados antes de iniciar.' })
  @ApiParam({
    name: 'servicioId',
    description: 'Identificador del servicio.',
    schema: { type: 'string', pattern: '^[1-9][0-9]{0,18}$', example: '9' },
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { motivo: { type: 'string', example: 'Devolución autorizada por cancelación.', minLength: 1, maxLength: 1000 } },
      required: ['motivo'],
    },
  })
  @ApiOkResponse({
    description: 'Anticipo revertido.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '31' },
        servicio_id: { type: 'string', example: '9' },
        tipo: { type: 'string', enum: ['anticipo'], example: 'anticipo' },
        monto: { type: 'string', example: '125.00' },
        moneda: { type: 'string', example: 'BOB' },
        metodo: { type: 'string', example: 'qr_simulado' },
        estado: { type: 'string', enum: ['revertido'], example: 'revertido' },
      },
      required: ['id', 'servicio_id', 'tipo', 'monto', 'moneda', 'metodo', 'estado'],
    },
  })
  @ApiBadRequestResponse({ description: 'El identificador o el motivo no son válidos.' })
  @ApiNotFoundResponse({ description: 'Servicio no encontrado.' })
  @ApiConflictResponse({ description: 'El servicio o el anticipo no cumplen las condiciones para la reversión.' })
  revertirAnticipo(
    @Req() solicitud: SolicitudAutenticada,
    @Param('servicioId') id: string,
    @Body('motivo') motivo: unknown,
  ) {
    if (typeof motivo !== 'string' || !motivo.trim() || motivo.trim().length > 1000) {
      throw new BadRequestException('Indica el motivo de la reversión.');
    }
    return this.ejecutar(solicitud, id, { tipo: 'revertir-anticipo', motivo: motivo.trim() });
  }

  private async ejecutar(solicitud: SolicitudAutenticada, id: string, accion: AccionPago) {
  this.validarId(id);

    const rol = accion.tipo === 'revertir-anticipo' ? 'administrador' :
      accion.tipo === 'confirmar-saldo' ? 'trabajador' : 'cliente';
    if (solicitud.user.rolActivo !== rol) {
      throw new ForbiddenException(`Activa el rol ${rol} para realizar esta operación.`);
    }

    try {
      return await this.registro.ejecutar(id, solicitud.user.sub, accion);
    } catch (error) {
      if (error instanceof ServicioInaccesible) {
        throw new NotFoundException(error.message);
      }
      if (error instanceof PagoNoPermitido) {
        throw new ConflictException(error.message);
      }
      throw error;
    }
  }
    private validarId(id: string) {
    if (!/^[1-9][0-9]{0,18}$/.test(id) || BigInt(id) > 9223372036854775807n) {
      throw new BadRequestException('El identificador de servicio es inválido.');
    }
  }
}
