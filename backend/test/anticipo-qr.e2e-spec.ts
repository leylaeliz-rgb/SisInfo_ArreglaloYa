import { randomInt } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { SeguridadAdapter } from '../src/auth/infrastructure/seguridad.adapter';
import {
  PASARELA_QR,
  type PasarelaQrPort,
} from '../src/pagos/infrastructure/pasarela-qr.adapter';

type FilaId = { id: string };

describe('Anticipo QR (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication();
    await app.init();
    db = app.get(DataSource);
  });

  afterAll(async () => {
    await app?.close();
  });

  async function crearServicioConPrecio() {
    const sufijo = randomInt(1000000000, 10000000000);
    return db.transaction(async (tx) => {
      const [{ id: cliente }] = await tx.query<FilaId[]>(
        `INSERT INTO usuarios (nombre_completo, telefono, password_hash)
         VALUES ('Cliente e2e QR', $1, 'prueba-e2e') RETURNING id`,
        [`71${sufijo}`],
      );
      const [{ id: trabajador }] = await tx.query<FilaId[]>(
        `INSERT INTO usuarios (nombre_completo, telefono, password_hash)
         VALUES ('Trabajador e2e QR', $1, 'prueba-e2e') RETURNING id`,
        [`72${sufijo}`],
      );
      await tx.query(
        `INSERT INTO usuario_roles (usuario_id, rol_id)
         SELECT $1, id FROM roles WHERE codigo = 'CLIENTE'`,
        [cliente],
      );
      const [{ id: zona }] = await tx.query<FilaId[]>(
        `INSERT INTO zonas (nombre, tipo) VALUES ($1, 'zona') RETURNING id`,
        [`Zona e2e QR ${sufijo}`],
      );
      await tx.query(
        `INSERT INTO perfiles_trabajador (usuario_id, zona_base_id) VALUES ($1, $2)`,
        [trabajador, zona],
      );
      const [{ id: solicitud }] = await tx.query<FilaId[]>(
        `INSERT INTO solicitudes_servicio (cliente_id, categoria_id, zona_id, modalidad, titulo, descripcion)
         VALUES ($1, (SELECT id FROM categorias ORDER BY id LIMIT 1), $2, 'publica', 'Prueba e2e QR', 'Servicio con precio fijado')
         RETURNING id`,
        [cliente, zona],
      );
      const [{ id: cotizacion }] = await tx.query<FilaId[]>(
        `INSERT INTO cotizaciones (solicitud_id, trabajador_id, monto_mano_obra, monto_estimado_total)
         VALUES ($1, $2, 1000, 1000) RETURNING id`,
        [solicitud, trabajador],
      );
      const [{ id: servicio }] = await tx.query<FilaId[]>(
        `INSERT INTO servicios (solicitud_id, cotizacion_id, cliente_id, trabajador_id, estado)
         VALUES ($1, $2, $3, $4, 'precio_fijado') RETURNING id`,
        [solicitud, cotizacion, cliente, trabajador],
      );
      await tx.query(
        `INSERT INTO resumen_financiero_servicio
           (servicio_id, monto_mano_obra, total_acordado, monto_anticipo, monto_saldo, monto_comision)
         VALUES ($1, 1000, 1000, 250, 750, 50)`,
        [servicio],
      );
      return { servicio, solicitud, cotizacion, zona, cliente, trabajador };
    });
  }

  it('devuelve 404 para la ruta antigua de anticipo', async () => {
    await request(app.getHttpServer()).put('/pagos/1/anticipo').expect(404);
  });

  it('guarda el vencimiento y renueva el mismo anticipo con una referencia nueva', async () => {
    const { servicio, solicitud, cotizacion, zona, cliente, trabajador } = await crearServicioConPrecio();
    const pasarela = app.get<PasarelaQrPort>(PASARELA_QR);
    const consulta = jest.spyOn(pasarela, 'consultar');
    try {
      const token = app.get(SeguridadAdapter).emitir(cliente, 'cliente');
      const http = request(app.getHttpServer());
      const ruta = `/pagos/${servicio}/anticipo/qr`;
      const autorizacion = { Authorization: `Bearer ${token}` };
      const generado = await http.post(ruta).set(autorizacion).expect(201);
      const { id, referencia_pasarela: referencia, monto, moneda } = generado.body;

      consulta.mockResolvedValueOnce({ referencia, monto, moneda, estado: 'vencido' });
      const vencido = await http.get(ruta).set(autorizacion).expect(200);
      expect(vencido.body).toMatchObject({ pago_id: id, referencia, estado: 'vencido' });
      const filasVencidas = await db.query(
        'SELECT estado, confirmado_en FROM pagos WHERE id = $1', [id],
      );
      expect(filasVencidas).toEqual([{ estado: 'vencido', confirmado_en: null }]);

      const renovado = await http.post(ruta).set(autorizacion).expect(201);
      expect(renovado.body).toMatchObject({ id, servicio_id: servicio, estado: 'pendiente', monto: '250.00', moneda: 'BOB' });
      expect(renovado.body.referencia_pasarela).toEqual(expect.any(String));
      expect(renovado.body.referencia_pasarela).not.toBe(referencia);
      const vigente = await http.get(ruta).set(autorizacion).expect(200);
      expect(vigente.body).toMatchObject({ pago_id: id, referencia: renovado.body.referencia_pasarela, estado: 'pendiente' });
    } finally {
      consulta.mockRestore();
      await db.transaction(async (tx) => {
        await tx.query('DELETE FROM pagos WHERE servicio_id = $1', [servicio]);
        await tx.query('DELETE FROM resumen_financiero_servicio WHERE servicio_id = $1', [servicio]);
        await tx.query('DELETE FROM servicios WHERE id = $1', [servicio]);
        await tx.query('DELETE FROM cotizaciones WHERE id = $1', [cotizacion]);
        await tx.query('DELETE FROM solicitudes_servicio WHERE id = $1', [solicitud]);
        await tx.query('DELETE FROM perfiles_trabajador WHERE usuario_id = $1', [trabajador]);
        await tx.query('DELETE FROM usuario_roles WHERE usuario_id = $1', [cliente]);
        await tx.query('DELETE FROM usuarios WHERE id = ANY($1::bigint[])', [[cliente, trabajador]]);
        await tx.query('DELETE FROM zonas WHERE id = $1', [zona]);
      });
    }
  });
});
