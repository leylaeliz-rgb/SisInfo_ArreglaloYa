import {
  BadRequestException, Body, ConflictException, Controller, ForbiddenException,
  Get, NotFoundException, Param, Put, Req, UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse, ApiBearerAuth, ApiBody, ApiConflictResponse, ApiForbiddenResponse, ApiNotFoundResponse,
  ApiOkResponse, ApiOperation, ApiParam, ApiTags, ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { AccionPago, PagoNoPermitido, ServicioInaccesible } from '../core/operaciones-pago';
import { ConsultarPagosService } from '../services/consultar.service';
import { RegistrarPagoService } from '../services/registrar-pago.service';

// Forma de un pago en las respuestas. Los importes viajan como texto para no perder decimales.
const esquemaPago = {
  type: 'object',
  properties: {
    id: { type: 'string', example: '7' },
    servicio_id: { type: 'string', example: '9' },
    tipo: { type: 'string', enum: ['anticipo', 'saldo'] },
    monto: { type: 'string', example: '250.00' },
    moneda: { type: 'string', example: 'BOB' },
    metodo: { type: 'string', enum: ['qr_simulado', 'efectivo', 'qr_acordado'] },
    estado: { type: 'string', enum: ['reportado', 'confirmado', 'revertido'] },
  },
};

@ApiTags('Pagos')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Falta el token de acceso o ya venció.' })
@Controller('pagos')
@UseGuards(AuthGuard)
export class PagosController {
  constructor(
    private readonly consulta: ConsultarPagosService,
    private readonly registro: RegistrarPagoService,
  ) {}

  @Get('me')
  @ApiOperation({
    summary: 'Listar mis pagos',
    description:
      'Devuelve los 100 pagos más recientes de los servicios en los que participa el usuario, como cliente o como ' +
      'trabajador. Un anticipo con reversión registrada aparece con estado `revertido`.',
  })
  @ApiOkResponse({ description: 'Lista de pagos, del más reciente al más antiguo.', schema: { type: 'array', items: esquemaPago } })
  listar(@Req() solicitud: SolicitudAutenticada) {
    return this.consulta.listar(solicitud.user.sub);
  }

  @Put(':servicioId/anticipo')
  @ApiOperation({
    summary: 'Registrar el anticipo (QR simulado)',
    description:
      'Rol activo: **cliente**. Registra el anticipo del servicio: el **25 %** del total acordado, pagado a la ' +
      'plataforma con un QR simulado. Queda `confirmado` de inmediato. El servicio debe tener el precio fijado o estar ' +
      'agendado, sin iniciar.\n\nEs idempotente: repetir la llamada devuelve el mismo pago sin crear otro.',
  })
  @ApiParam({ name: 'servicioId', description: 'Id del servicio.', example: '9' })
  @ApiOkResponse({ description: 'Anticipo registrado (o el ya existente).', schema: esquemaPago })
  @ApiBadRequestResponse({ description: 'El identificador de servicio no es válido.' })
  @ApiForbiddenResponse({ description: 'El rol activo no es cliente.' })
  @ApiNotFoundResponse({ description: 'El servicio no existe o el usuario no es su cliente.' })
  @ApiConflictResponse({ description: 'El servicio está cancelado, no está en el estado correcto o falta el resumen financiero.' })
  anticipo(@Req() solicitud: SolicitudAutenticada, @Param('servicioId') id: string) {
    return this.ejecutar(solicitud, id, { tipo: 'anticipo' });
  }

  @Put(':servicioId/saldo')
  @ApiOperation({
    summary: 'Reportar el pago del saldo',
    description:
      'Rol activo: **cliente**. Después de que el servicio termina, el cliente declara que pagó el saldo ' +
      '(total acordado menos el anticipo) directamente al trabajador. El pago queda `reportado`: todavía no cuenta ' +
      'como cobrado hasta que el trabajador confirme que lo recibió.\n\n' +
      'Requiere el anticipo confirmado y que el cliente indique que quedó conforme (`conforme: true`).',
  })
  @ApiParam({ name: 'servicioId', description: 'Id del servicio.', example: '9' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['metodo', 'conforme'],
      properties: {
        metodo: { type: 'string', enum: ['efectivo', 'qr_acordado'], example: 'efectivo' },
        conforme: { type: 'boolean', enum: [true], description: 'Debe ser true: el cliente confirma que quedó conforme.' },
      },
    },
  })
  @ApiOkResponse({ description: 'Saldo reportado (o el ya existente).', schema: esquemaPago })
  @ApiBadRequestResponse({ description: 'Falta confirmar la conformidad, el método no es válido o el id es inválido.' })
  @ApiForbiddenResponse({ description: 'El rol activo no es cliente.' })
  @ApiNotFoundResponse({ description: 'El servicio no existe o el usuario no es su cliente.' })
  @ApiConflictResponse({ description: 'El servicio no está finalizado, falta el anticipo o ya existe un pago con otras condiciones.' })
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
  @ApiOperation({
    summary: 'Confirmar la recepción del saldo',
    description:
      'Rol activo: **trabajador**. El trabajador confirma que recibió el saldo que el cliente reportó. El pago pasa ' +
      'de `reportado` a `confirmado`. Un comprobante o el reporte del cliente no bastan por sí solos: hace falta esta ' +
      'confirmación de quien cobra.\n\nEs idempotente.',
  })
  @ApiParam({ name: 'servicioId', description: 'Id del servicio.', example: '9' })
  @ApiOkResponse({ description: 'Saldo confirmado.', schema: esquemaPago })
  @ApiBadRequestResponse({ description: 'El identificador de servicio no es válido.' })
  @ApiForbiddenResponse({ description: 'El rol activo no es trabajador.' })
  @ApiNotFoundResponse({ description: 'El servicio no existe o el usuario no es su trabajador.' })
  @ApiConflictResponse({ description: 'El servicio no está finalizado o el cliente todavía no reportó el saldo.' })
  confirmarSaldo(@Req() solicitud: SolicitudAutenticada, @Param('servicioId') id: string) {
    return this.ejecutar(solicitud, id, { tipo: 'confirmar-saldo' });
  }

  @Put(':servicioId/anticipo/reversion')
  @ApiOperation({
    summary: 'Revertir un anticipo',
    description:
      'Rol activo: **administrador**. Devuelve el anticipo simulado de un servicio cancelado antes de iniciar. ' +
      'Si cancela el cliente, la devolución solo procede cuando la visita estaba agendada con al menos 2 horas de ' +
      'anticipación. Se registra la reversión con su motivo; el pago pasa a verse como `revertido`.',
  })
  @ApiParam({ name: 'servicioId', description: 'Id del servicio.', example: '9' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['motivo'],
      properties: { motivo: { type: 'string', maxLength: 1000, example: 'Cancelación del cliente con aviso suficiente.' } },
    },
  })
  @ApiOkResponse({ description: 'Anticipo revertido.', schema: esquemaPago })
  @ApiBadRequestResponse({ description: 'El motivo está vacío o supera los 1000 caracteres, o el id no es válido.' })
  @ApiForbiddenResponse({ description: 'El rol activo no es administrador.' })
  @ApiNotFoundResponse({ description: 'El servicio no existe.' })
  @ApiConflictResponse({
    description: 'El servicio no está cancelado antes de iniciar, no hay un anticipo simulado confirmado o no se cumple la ventana de devolución.',
  })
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
    if (!/^[1-9][0-9]{0,18}$/.test(id) || BigInt(id) > 9223372036854775807n) {
      throw new BadRequestException('El identificador de servicio es inválido.');
    }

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
}
