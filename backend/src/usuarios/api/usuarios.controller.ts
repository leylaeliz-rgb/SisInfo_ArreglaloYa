import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../../auth/api/auth.guard';
import type { SolicitudAutenticada } from '../../auth/api/auth.guard';
import { UsuariosService } from '../services/usuarios.service';

import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';

@Controller('usuarios/me')
@ApiTags('Usuarios')
@ApiBearerAuth()
@UseGuards(AuthGuard)
export class UsuariosController {
  constructor(private readonly usuarios: UsuariosService) {}

  @Get()
  @ApiOperation({
    summary: 'Consultar mi perfil',
    description: 'Obtiene los datos de la cuenta del usuario autenticado.',
  })
  @ApiResponse({
    status: 200,
    description: 'Datos del usuario obtenidos correctamente.',
    schema: {
      example: {
        id: '123',
        nombreCompleto: 'Juan Pérez',
        telefono: '70712345',
        roles: ['cliente', 'trabajador'],
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Token ausente, inválido o expirado.',
  })
  consultar(@Req() solicitud: SolicitudAutenticada) {
    return this.usuarios.buscar(solicitud.user.sub);
  }

  @Get('roles')
  @ApiOperation({
    summary: 'Consultar mis roles',
    description: 'Devuelve los roles asignados a la cuenta autenticada.',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de roles del usuario.',
    schema: {
      example: ['cliente', 'trabajador'],
    },
  })
  @ApiResponse({
    status: 401,
    description: 'No autenticado.',
  })
  roles(@Req() solicitud: SolicitudAutenticada) {
    return solicitud.user.roles;
  }
}