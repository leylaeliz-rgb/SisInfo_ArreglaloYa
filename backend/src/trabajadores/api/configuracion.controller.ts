import { BadRequestException, Body, ConflictException, Controller, Put, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { entero, exigirRol, id } from '../../shared/api/validacion';
import { ConfiguracionTrabajadorService } from '../services/configuracion.service';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiBearerAuth,
} from '@nestjs/swagger';

@Controller('trabajadores/me')
@ApiTags('Trabajadores')
@ApiBearerAuth()
@UseGuards(AuthGuard)
export class ConfiguracionTrabajadorController {
  constructor(private readonly configuracion: ConfiguracionTrabajadorService) {}

  @Put('especialidades')
  @ApiOperation({
  summary: 'Configurar especialidades',
  description: 'Reemplaza la lista de categorías profesionales del trabajador.',
})
@ApiBody({
  schema: {
    type: 'object',
    required: ['categoriaIds'],
    properties: {
      categoriaIds: {
        type: 'array',
        maxItems: 100,
        items: { type: 'string', example: '1' },
        example: ['1', '2', '3'],
        description: 'IDs de categorías activas.',
      },
    },
  },
})
@ApiResponse({
  status: 200,
  description: 'Especialidades configuradas.',
  schema: {
    example: {
      categoriaIds: ['1', '2', '3'],
    },
  },
})
@ApiResponse({ status: 400, description: 'Lista inválida o IDs incorrectos.' })
@ApiResponse({ status: 401, description: 'No autenticado.' })
@ApiResponse({ status: 403, description: 'Debe tener activo el rol trabajador.' })
@ApiResponse({ status: 409, description: 'No existe el perfil o alguna categoría no está activa.' })
  async especialidades(@Req() solicitud: SolicitudAutenticada, @Body('categoriaIds') entrada: unknown) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    const categoriaIds = this.listaIds(entrada);
    this.verificar(await this.configuracion.especialidades(solicitud.user.sub, categoriaIds));
    return { categoriaIds };
  }

  @Put('cobertura')
  @ApiOperation({
  summary: 'Configurar zonas de cobertura',
  description: 'Reemplaza las zonas geográficas donde el trabajador ofrece sus servicios.',
})
@ApiBody({
  schema: {
    type: 'object',
    required: ['zonaIds'],
    properties: {
      zonaIds: {
        type: 'array',
        maxItems: 100,
        items: { type: 'string' },
        example: ['1', '2'],
        description: 'IDs de zonas activas.',
      },
    },
  },
})
@ApiResponse({
  status: 200,
  description: 'Zonas de cobertura configuradas.',
  schema: {
    example: {
      zonaIds: ['1', '2'],
    },
  },
})
@ApiResponse({ status: 400, description: 'Lista de zonas inválida.' })
@ApiResponse({ status: 401, description: 'No autenticado.' })
@ApiResponse({ status: 403, description: 'Debe tener activo el rol trabajador.' })
@ApiResponse({ status: 409, description: 'No existe el perfil o alguna zona no está activa.' })
  async cobertura(@Req() solicitud: SolicitudAutenticada, @Body('zonaIds') entrada: unknown) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    const zonaIds = this.listaIds(entrada);
    this.verificar(await this.configuracion.cobertura(solicitud.user.sub, zonaIds));
    return { zonaIds };
  }

  @Put('horarios')
  @ApiOperation({
  summary: 'Configurar horarios de atención',
  description: 'Reemplaza los horarios semanales de disponibilidad del trabajador. No permite franjas superpuestas.',
})
@ApiBody({
  schema: {
    type: 'object',
    required: ['franjas'],
    properties: {
      franjas: {
        type: 'array',
        maxItems: 100,
        example: [
          { dia: 1, inicio: '08:00', fin: '12:00' },
          { dia: 1, inicio: '14:00', fin: '18:00' },
          { dia: 2, inicio: '09:00', fin: '17:00' },
        ],
        items: {
          type: 'object',
          required: ['dia', 'inicio', 'fin'],
          properties: {
            dia: { type: 'integer', minimum: 0, maximum: 6, example: 1 },
            inicio: { type: 'string', example: '08:00' },
            fin: { type: 'string', example: '12:00' },
          },
        },
      },
    },
  },
})
@ApiResponse({
  status: 200,
  description: 'Horarios configurados.',
  schema: {
    example: {
      franjas: [
        { dia: 1, inicio: '08:00', fin: '12:00' },
        { dia: 1, inicio: '14:00', fin: '18:00' },
      ],
    },
  },
})
@ApiResponse({ status: 400, description: 'Franjas inválidas, horarios incorrectos o franjas superpuestas.' })
@ApiResponse({ status: 401, description: 'No autenticado.' })
@ApiResponse({ status: 403, description: 'Debe tener activo el rol trabajador.' })
@ApiResponse({ status: 409, description: 'No existe el perfil profesional.' })
  async horarios(@Req() solicitud: SolicitudAutenticada, @Body('franjas') entrada: unknown) {
    exigirRol(solicitud.user.rolActivo, 'trabajador');
    if (!Array.isArray(entrada) || entrada.length > 100) {
      throw new BadRequestException('Envía hasta 100 franjas.');
    }

    const franjas = entrada.map((valor: unknown) => {
      const franja = valor as Record<string, unknown> | null;
      const dia = entero(0, 6)(franja?.dia);
      const { inicio, fin } = franja ?? {};
      const formato = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
      if (typeof inicio !== 'string' || typeof fin !== 'string' ||
          !formato.test(inicio) || !formato.test(fin) || inicio >= fin) {
        throw new BadRequestException('Usa horas HH:mm con inicio anterior a fin.');
      }
      return { dia, inicio, fin };
    }).sort((a, b) => a.dia - b.dia || a.inicio.localeCompare(b.inicio));

    if (franjas.some((actual, i) => i > 0 && franjas[i - 1].dia === actual.dia &&
        franjas[i - 1].fin > actual.inicio)) {
      throw new BadRequestException('Las franjas del mismo día no pueden solaparse.');
    }

    this.verificar(await this.configuracion.horarios(solicitud.user.sub, franjas));
    return { franjas };
  }

  private listaIds(entrada: unknown): string[] {
    if (!Array.isArray(entrada) || entrada.length > 100) {
      throw new BadRequestException('Envía una lista de hasta 100 IDs.');
    }
    return [...new Set(entrada.map(id))];
  }

  private verificar(guardado: boolean) {
    if (!guardado) {
      throw new ConflictException('Crea el perfil primero y comprueba que los IDs estén activos.');
    }
  }
}
