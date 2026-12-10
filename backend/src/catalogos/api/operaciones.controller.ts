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
import { Body, Controller, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { booleano, exigirRol, id, opcion, texto } from '../../shared/api/validacion';
import type { TipoZona } from '../core/operaciones.repository';
import { OperacionesCatalogosService } from '../services/operaciones.service';
import { codigoCategoria, opcional, zonaPadre } from './campos';

type Cuerpo = Record<string, unknown> | undefined;

@ApiTags('Catálogos')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Se requiere una sesión válida con token Bearer.' })
@ApiForbiddenResponse({ description: 'El rol activo no permite esta operación.' })
@Controller('catalogos')
@UseGuards(AuthGuard)
export class OperacionesCatalogosController {
  constructor(private readonly operaciones: OperacionesCatalogosService) {}

  @Post('categorias')
  @ApiOperation({
    summary: 'Crear una categoría de servicio',
    description: 'Administración. Normaliza el código a mayúsculas al guardarlo.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        codigo: {
          type: 'string',
          example: 'CARPINTERIA',
          minLength: 2,
          maxLength: 40,
          pattern: '^[A-Za-z0-9_]{2,40}$',
        },
        nombre: { type: 'string', example: 'Carpintería', minLength: 1, maxLength: 100 },
        descripcion: { type: 'string', example: 'Reparación de muebles.', minLength: 1, maxLength: 500 },
      },
      required: ['codigo', 'nombre'],
    },
  })
  @ApiCreatedResponse({
    description: 'Categoría creada.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '3' },
        codigo: { type: 'string', example: 'CARPINTERIA' },
        nombre: { type: 'string', example: 'Carpintería' },
        descripcion: { type: 'string', example: 'Reparación de muebles.', nullable: true },
        activa: { type: 'boolean', example: true },
      },
      required: ['id', 'codigo', 'nombre', 'descripcion', 'activa'],
    },
  })
  @ApiBadRequestResponse({ description: 'Código, nombre o descripción inválidos.' })
  @ApiConflictResponse({ description: 'El código o el nombre ya existe.' })
  crearCategoria(@Req() solicitud: SolicitudAutenticada, @Body() cuerpo: Cuerpo) {
    exigirRol(solicitud.user.rolActivo, 'administrador');
    return this.operaciones.crearCategoria(solicitud.user.sub, {
      codigo: codigoCategoria(cuerpo?.codigo),
      nombre: texto(100)(cuerpo?.nombre),
      descripcion: opcional(texto(500))(cuerpo?.descripcion),
    });
  }

  @Patch('categorias/:id')
  @ApiOperation({
    summary: 'Editar una categoría',
    description:
      'Administración. Envía al menos uno de los campos editables. Se puede activar o desactivar la categoría.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador de categoría.',
    schema: {
      type: 'string',
      pattern: '^[1-9][0-9]{0,18}$',
      example: '12',
      description: 'Entero positivo en texto, hasta 9223372036854775807.',
    },
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        nombre: { type: 'string', example: 'Carpintería', minLength: 1, maxLength: 100 },
        descripcion: { type: 'string', example: 'Reparación de muebles.', minLength: 1, maxLength: 500 },
        activa: { type: 'boolean', example: false },
      },
      minProperties: 1,
    },
  })
  @ApiOkResponse({
    description: 'Categoría actualizada.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '3' },
        codigo: { type: 'string', example: 'CARPINTERIA' },
        nombre: { type: 'string', example: 'Carpintería' },
        descripcion: { type: 'string', example: 'Reparación de muebles.', nullable: true },
        activa: { type: 'boolean', example: true },
      },
      required: ['id', 'codigo', 'nombre', 'descripcion', 'activa'],
    },
  })
  @ApiBadRequestResponse({
    description: 'Identificador inválido, campos inválidos o ningún cambio indicado.',
  })
  @ApiNotFoundResponse({ description: 'Categoría inexistente.' })
  @ApiConflictResponse({ description: 'Nombre en uso por otra categoría.' })
  editarCategoria(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
    @Body() cuerpo: Cuerpo,
  ) {
    exigirRol(solicitud.user.rolActivo, 'administrador');
    return this.operaciones.editarCategoria(solicitud.user.sub, id(recursoId), {
      nombre: opcional(texto(100))(cuerpo?.nombre),
      descripcion: opcional(texto(500))(cuerpo?.descripcion),
      activa: opcional(booleano)(cuerpo?.activa),
    });
  }

  @Post('zonas')
  @ApiOperation({
    summary: 'Crear una zona de atención',
    description:
      'Administración. Si se indica una zona padre, debe estar activa y ser de nivel superior. Un macrodistrito carece de padre.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        nombre: { type: 'string', example: 'Cala Cala', minLength: 1, maxLength: 120 },
        tipo: { type: 'string', example: 'zona', enum: ['zona', 'otb', 'macrodistrito'] },
        zonaPadreId: {
          type: 'string',
          example: '12',
          pattern: '^[1-9][0-9]{0,18}$',
          description: 'Entero positivo en texto, hasta 9223372036854775807.',
          nullable: true,
        },
      },
      required: ['nombre', 'tipo'],
    },
  })
  @ApiCreatedResponse({
    description: 'Zona creada.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '5' },
        nombre: { type: 'string', example: 'Cala Cala' },
        tipo: { type: 'string', example: 'zona', enum: ['zona', 'otb', 'macrodistrito'] },
        zonaPadreId: { type: 'string', example: '1', nullable: true },
        activa: { type: 'boolean', example: true },
      },
      required: ['id', 'nombre', 'tipo', 'zonaPadreId', 'activa'],
    },
  })
  @ApiBadRequestResponse({ description: 'Datos inválidos, padre inexistente o jerarquía incompatible.' })
  @ApiConflictResponse({ description: 'Padre inactivo o nombre duplicado bajo el mismo padre.' })
  crearZona(@Req() solicitud: SolicitudAutenticada, @Body() cuerpo: Cuerpo) {
    exigirRol(solicitud.user.rolActivo, 'administrador');
    return this.operaciones.crearZona(solicitud.user.sub, {
      nombre: texto(120)(cuerpo?.nombre),
      tipo: opcion('macrodistrito', 'zona', 'otb')(cuerpo?.tipo) as TipoZona,
      zonaPadreId: zonaPadre(cuerpo?.zonaPadreId) ?? undefined,
    });
  }

  @Patch('zonas/:id')
  @ApiOperation({
    summary: 'Editar una zona de atención',
    description:
      'Administración. Envía al menos un campo. Omite zonaPadreId para conservar el padre o envía null para quitarlo.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador de zona.',
    schema: {
      type: 'string',
      pattern: '^[1-9][0-9]{0,18}$',
      example: '12',
      description: 'Entero positivo en texto, hasta 9223372036854775807.',
    },
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        nombre: { type: 'string', example: 'Cala Cala', minLength: 1, maxLength: 120 },
        zonaPadreId: {
          type: 'string',
          example: '12',
          pattern: '^[1-9][0-9]{0,18}$',
          description: 'Entero positivo en texto, hasta 9223372036854775807.',
          nullable: true,
        },
        activa: { type: 'boolean', example: true },
      },
      minProperties: 1,
    },
  })
  @ApiOkResponse({
    description: 'Zona actualizada.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '5' },
        nombre: { type: 'string', example: 'Cala Cala' },
        tipo: { type: 'string', example: 'zona', enum: ['zona', 'otb', 'macrodistrito'] },
        zonaPadreId: { type: 'string', example: '1', nullable: true },
        activa: { type: 'boolean', example: true },
      },
      required: ['id', 'nombre', 'tipo', 'zonaPadreId', 'activa'],
    },
  })
  @ApiBadRequestResponse({ description: 'Identificador, campos o jerarquía inválidos.' })
  @ApiNotFoundResponse({ description: 'Zona inexistente.' })
  @ApiConflictResponse({
    description: 'Nombre duplicado, padre inactivo o intento de desactivar una zona con hijas activas.',
  })
  editarZona(
    @Req() solicitud: SolicitudAutenticada,
    @Param('id') recursoId: string,
    @Body() cuerpo: Cuerpo,
  ) {
    exigirRol(solicitud.user.rolActivo, 'administrador');
    return this.operaciones.editarZona(solicitud.user.sub, id(recursoId), {
      nombre: opcional(texto(120))(cuerpo?.nombre),
      zonaPadreId: zonaPadre(cuerpo?.zonaPadreId),
      activa: opcional(booleano)(cuerpo?.activa),
    });
  }
}