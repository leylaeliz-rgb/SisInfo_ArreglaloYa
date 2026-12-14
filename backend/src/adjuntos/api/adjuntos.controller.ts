import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiPayloadTooLargeResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  BadRequestException, Controller, Get, Header, NotFoundException, Param, Post, Req,
  StreamableFile, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { id, opcion, texto } from '../../shared/api/validacion';
import { AdjuntoNoPermitido, TipoAdjunto } from '../core/adjuntos.repository';
import { AdjuntosService } from '../services/adjuntos.service';

@ApiTags('Adjuntos')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Se requiere una sesión válida con token Bearer.' })
@Controller('adjuntos')
@UseGuards(AuthGuard)
export class AdjuntosController {
  constructor(private readonly adjuntos: AdjuntosService) {}

  private tipo(entrada: string) {
    return opcion('solicitudes', 'pagos', 'reclamos')(entrada) as TipoAdjunto;
  }

  private async responder<T>(operacion: Promise<T>): Promise<T> {
    try { return await operacion; }
    catch (error) {
      if (error instanceof AdjuntoNoPermitido) {
        throw new BadRequestException('No se permite este adjunto. Revisa los permisos, el estado y el límite de cinco fotos.');
      }
      throw error;
    }
  }

  @Get(':tipo/:id')
  @ApiOperation({
    summary: 'Listar los adjuntos de un recurso',
    description:
      'Consulta con sesión. Administración puede leer los tres tipos. En pagos acceden los participantes del servicio y en reclamos, el titular. En solicitudes acceden el titular, el trabajador contratado o un trabajador aprobado que pueda ver la solicitud abierta.',
  })
  @ApiParam({
    name: 'tipo',
    enum: ['solicitudes', 'pagos', 'reclamos'],
    description: 'Tipo de recurso al que pertenece el archivo.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador de la solicitud, el pago o el reclamo.',
    schema: {
      type: 'string',
      example: '12',
      pattern: '^[1-9][0-9]{0,18}$',
      description: 'Entero positivo en texto, hasta 9223372036854775807.',
    },
  })
  @ApiOkResponse({
    description: 'Archivos disponibles, ordenados por registro.',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '1b3c7169-cd81-4aff-bf8c-a1ff40e45b20', format: 'uuid' },
          nombre: { type: 'string', example: 'evidencia.jpg' },
          estado_revision: { type: 'string', enum: ['pendiente', 'aprobado', 'rechazado'] },
        },
        required: ['id', 'nombre'],
      },
    },
  })
  @ApiBadRequestResponse({
    description: 'Tipo o identificador inválido, recurso inexistente o sin permiso de lectura.',
  })
  listar(@Req() solicitud: SolicitudAutenticada, @Param('tipo') tipo: string, @Param('id') recurso: string) {
    return this.responder(this.adjuntos.listar(this.tipo(tipo), id(recurso), solicitud.user.sub,
      solicitud.user.rolActivo === 'administrador'));
  }

  @Post(':tipo/:id')
  @ApiOperation({
    summary: 'Subir un archivo adjunto',
    description:
      'Envía un archivo por petición, hasta 2 MiB. El titular puede añadir hasta cinco fotos PNG o JPEG a una solicitud publicada o que recibe ofertas. Los participantes pueden adjuntar comprobantes a un pago si el servicio sigue sin cancelar; los comprobantes de anticipos quedan pendientes de revisión administrativa. El titular puede añadir evidencia a un reclamo pendiente o en revisión. Pagos y reclamos admiten también PDF.',
  })
  @ApiParam({
    name: 'tipo',
    enum: ['solicitudes', 'pagos', 'reclamos'],
    description: 'Tipo de recurso al que pertenece el archivo.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador de la solicitud, el pago o el reclamo.',
    schema: {
      type: 'string',
      example: '12',
      pattern: '^[1-9][0-9]{0,18}$',
      description: 'Entero positivo en texto, hasta 9223372036854775807.',
    },
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        archivo: { type: 'string', format: 'binary', description: 'Selecciona el archivo en tu equipo.' },
      },
      required: ['archivo'],
    },
  })
  @ApiCreatedResponse({
    description: 'Archivo guardado. El id devuelto es la clave de descarga.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '1b3c7169-cd81-4aff-bf8c-a1ff40e45b20', format: 'uuid' },
        nombre: { type: 'string', example: 'evidencia.jpg' },
      },
      required: ['id', 'nombre'],
    },
  })
  @ApiBadRequestResponse({
    description:
      'Archivo vacío o no admitido, datos inválidos, límite de fotos alcanzado o recurso sin permiso de escritura.',
  })
  @ApiPayloadTooLargeResponse({ description: 'El archivo supera los 2 MiB.' })
  @UseInterceptors(FileInterceptor('archivo', { limits: { files: 1, fileSize: 2097152 } }))
  subir(
    @Req() solicitud: SolicitudAutenticada, @Param('tipo') tipo: string, @Param('id') recurso: string,
    @UploadedFile() archivo: { originalname: string; buffer: Buffer } | undefined,
  ) {
    if (!archivo?.buffer?.length) throw new BadRequestException('Adjunta un archivo.');
    const bytes = archivo.buffer;
    const mime = bytes.subarray(0, 5).toString('ascii') === '%PDF-' ? 'application/pdf' :
      bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' ? 'image/png' :
      bytes.subarray(0, 3).toString('hex') === 'ffd8ff' ? 'image/jpeg' : null;
    if (!mime) throw new BadRequestException('Usa PDF, PNG o JPEG.');
    return this.responder(this.adjuntos.guardar(this.tipo(tipo), id(recurso), solicitud.user.sub,
      texto(255)(archivo.originalname), mime, bytes));
  }

  @Get('archivo/:clave/descarga')
  @ApiOperation({
    summary: 'Descargar un adjunto',
    description:
      'Usa la clave devuelta al subir o listar archivos. Se requiere permiso de lectura sobre el recurso de origen.',
  })
  @ApiParam({
    name: 'clave',
    description: 'Clave de descarga del archivo.',
    schema: { type: 'string', example: '1b3c7169-cd81-4aff-bf8c-a1ff40e45b20', format: 'uuid' },
  })
  @ApiOkResponse({
    description: 'Contenido del archivo como descarga.',
    content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } },
  })
  @ApiBadRequestResponse({ description: 'La clave tiene un formato inválido.' })
  @ApiNotFoundResponse({ description: 'Archivo inexistente o sin acceso para esta cuenta.' })
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async descargar(@Req() solicitud: SolicitudAutenticada, @Param('clave') clave: string) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clave)) {
      throw new BadRequestException('Archivo inválido.');
    }
    const archivo = await this.adjuntos.descargar(clave, solicitud.user.sub, solicitud.user.rolActivo === 'administrador');
    if (!archivo) throw new NotFoundException();
    return new StreamableFile(archivo.contenido, {
      type: 'application/octet-stream',
      disposition: "attachment; filename*=UTF-8''" + encodeURIComponent(archivo.nombre),
    });
  }
}
