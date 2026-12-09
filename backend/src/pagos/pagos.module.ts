import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PagosController } from './api/pagos.controller';
import { PagosTypeOrmRepository } from './infrastructure/consulta.typeorm-repository';
import { ConsultarPagosService } from './services/consultar.service';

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
  controllers: [PagosController],
  providers: [
    PagosTypeOrmRepository,
    OperacionesPagoTypeOrmRepository,
    PasarelaQrPruebaAdapter,
{
  provide: PASARELA_QR,
  useExisting: PasarelaQrPruebaAdapter,
},
    {
      provide: RegistrarPagoService,
      inject: [OperacionesPagoTypeOrmRepository],
      useFactory: (repo: OperacionesPagoTypeOrmRepository) => new RegistrarPagoService(repo),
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
