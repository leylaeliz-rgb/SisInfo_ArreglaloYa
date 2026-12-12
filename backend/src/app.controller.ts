
import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AppService } from './app.service';

@ApiTags('Sistema')
@Controller()
export class AppController {

  constructor(private readonly appService: AppService) {}

  @Get()
  @ApiOperation({ summary: 'Obtener saludo de la API' })
  @ApiOkResponse({ description: 'La API está disponible y devuelve el mensaje de bienvenida.', schema: { type: 'string' } })
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health')
  @ApiOperation({ summary: 'Consultar el estado de salud y la conexión de la API' })
  @ApiOkResponse({ description: 'Estado de salud del backend y conexión con la base de datos.' })
  getHealth() {
    return this.appService.getHealth();
  }
}
