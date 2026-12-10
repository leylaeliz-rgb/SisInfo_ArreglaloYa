import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LiquidacionesController } from './api/liquidaciones.controller';
import { PagosController } from './api/pagos.controller';
import { LiquidacionesTypeOrmRepository } from './infrastructure/liquidaciones.repository';
import { PagosTypeOrmRepository } from './infrastructure/consulta.typeorm-repository';
import { ConsultarPagosService } from './services/consultar.service';
import { LiquidacionesService } from './services/liquidaciones.service';

import { OperacionesPagoTypeOrmRepository } from './infrastructure/operaciones-pago.repository';
import { RegistrarPagoService } from './services/registrar-pago.service';

import { AnticipoQrService } from './services/anticipo-qr.service';
import type { PasarelaQrPort } from './infrastructure/pasarela-qr.adapter';
import {
  PASARELA_QR,
  PasarelaQrPruebaAdapter,
} from './infrastructure/pasarela-qr.adapter';

@Module({
  imports: [AuthModule],
  controllers: [PagosController, LiquidacionesController],
  providers: [
    PagosTypeOrmRepository,
    OperacionesPagoTypeOrmRepository,
    LiquidacionesTypeOrmRepository,
    {
      provide: LiquidacionesService,
      inject: [LiquidacionesTypeOrmRepository],
      useFactory: (repo: LiquidacionesTypeOrmRepository) => new LiquidacionesService(repo),
    },
    PasarelaQrPruebaAdapter,
{
  provide: PASARELA_QR,
  useExisting: PasarelaQrPruebaAdapter,
},
    {
      provide: RegistrarPagoService,
      inject: [OperacionesPagoTypeOrmRepository, LiquidacionesService],
      useFactory: (repo: OperacionesPagoTypeOrmRepository, liquidaciones: LiquidacionesService) =>
        new RegistrarPagoService(repo, liquidaciones),
    },
    {
      provide: AnticipoQrService,
      inject: [
        OperacionesPagoTypeOrmRepository,
        PASARELA_QR,
      ],
      useFactory: (
        repo: OperacionesPagoTypeOrmRepository,
        pasarela: PasarelaQrPort,
      ) => new AnticipoQrService(repo, pasarela),
    },
    {
      provide: ConsultarPagosService,
      inject: [PagosTypeOrmRepository],
      useFactory: (repo: PagosTypeOrmRepository) => new ConsultarPagosService(repo),
    },
  ],
})
export class PagosModule {}
