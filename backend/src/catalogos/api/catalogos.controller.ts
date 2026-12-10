import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Controller, Get } from '@nestjs/common';
import { ConsultarCatalogosService } from '../services/consultar-catalogos.service';

@ApiTags('Catálogos')
@Controller('catalogos')
export class CatalogosController {
  constructor(private readonly catalogos: ConsultarCatalogosService) {}

  @Get('categorias')
  @ApiOperation({
    summary: 'Consultar categorías activas',
    description: 'Consulta pública de los oficios disponibles, ordenados por nombre.',
  })
  @ApiOkResponse({
    description: 'Lista de categorías activas.',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '3' },
          codigo: { type: 'string', example: 'CARPINTERIA' },
          nombre: { type: 'string', example: 'Carpintería' },
          descripcion: { type: 'string', example: 'Reparación de muebles.', nullable: true },
        },
        required: ['id', 'codigo', 'nombre', 'descripcion'],
      },
    },
  })
  listarCategorias() {
    return this.catalogos.listarCategorias();
  }

  @Get('zonas')
  @ApiOperation({
    summary: 'Consultar zonas activas',
    description:
      'Consulta pública de la cobertura geográfica. Los resultados se ordenan por nivel y después por nombre.',
  })
  @ApiOkResponse({
    description: 'Zonas activas con su referencia al nivel superior.',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '5' },
          nombre: { type: 'string', example: 'Cala Cala' },
          tipo: { type: 'string', example: 'zona', enum: ['zona', 'otb', 'macrodistrito'] },
          zonaPadreId: { type: 'string', example: '1', nullable: true },
        },
        required: ['id', 'nombre', 'tipo', 'zonaPadreId'],
      },
    },
  })
  listarZonas() {
    return this.catalogos.listarZonas();
  }
}
