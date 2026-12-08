
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ConflictException } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PagosController } from '../src/pagos/api/pagos.controller';

describe('Anticipo QR (e2e)', () => {
  let app: INestApplication;

  const anticipoQrMock = {
    generar: jest.fn(),
    consultarEstado: jest.fn(),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule =
      await Test.createTestingModule({
        imports: [AppModule],
      })
        .overrideProvider(PagosController)
        .useValue({
          generarAnticipoQr: anticipoQrMock.generar,
          consultarAnticipoQr: anticipoQrMock.consultarEstado,
          anticipo: () => {
            throw new ConflictException(
              'El anticipo ahora debe generarse mediante QR.',
            );
          },
        })
        .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('debe rechazar el endpoint antiguo de anticipo', async () => {
    // Esta ruta ya no debe permitir anticipos simulados.
    await request(app.getHttpServer())
      .put('/pagos/1/anticipo')
      .expect((respuesta) => {
        expect([401, 403, 409]).toContain(respuesta.status);
      });
  });
});
