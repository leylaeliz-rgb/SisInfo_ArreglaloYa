import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module';

// Esta prueba usa la base de datos real indicada en backend/.env.
// Requiere haber ejecutado database/scripts hasta 09_liquidaciones.sql.
// Crea sus propios datos con un teléfono único y los borra al terminar.
describe('Liquidación manual al trabajador (e2e)', () => {
  const PASSWORD = 'Clave-e2e-12345';
  const sufijo = String(Date.now()).slice(-8);
  const tel = (n: number) => `7${sufijo}${n}`;

  let app: INestApplication<App>;
  let db: DataSource;

  let clienteId: string;
  let trabajadorId: string;
  let otroTrabajadorId: string;
  let adminId: string;
  let zonaId: string;
  let tokenCliente: string;
  let tokenTrabajador: string;
  let tokenOtroTrabajador: string;
  let tokenAdmin: string;
  const serviciosCreados: { servicio: string; cotizacion: string; solicitud: string }[] = [];

  const http = () => request(app.getHttpServer());
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
  const filasDe = (servicio: string) => db.query('SELECT * FROM liquidaciones WHERE servicio_id = $1', [servicio]);

  async function registrar(nombre: string, telefono: string, rol: 'cliente' | 'trabajador'): Promise<string> {
    const r = await http()
      .post('/auth/register')
      .send({ nombreCompleto: nombre, telefono, password: PASSWORD, rol })
      .expect(201);
    return r.body.id as string;
  }

  async function iniciarSesion(telefono: string, rolActivo: string): Promise<string> {
    const login = await http().post('/auth/login').send({ telefono, password: PASSWORD }).expect(200);
    if (login.body.rolActivo === rolActivo) return login.body.accessToken as string;
    const cambio = await http()
      .patch('/auth/active-role')
      .set(bearer(login.body.accessToken))
      .send({ rol: rolActivo })
      .expect(200);
    return cambio.body.accessToken as string;
  }

  /** Servicio finalizado cuyo saldo el cliente ya reportó, listo para que el trabajador lo confirme. */
  async function servicioConSaldoReportado(precio: number, anticipo: number): Promise<string> {
    const [solicitud] = await db.query(
      `INSERT INTO solicitudes_servicio (cliente_id, categoria_id, zona_id, modalidad, titulo, descripcion)
       VALUES ($1, (SELECT id FROM categorias ORDER BY id LIMIT 1), $2, 'publica', 'e2e liquidación', 'Prueba e2e')
       RETURNING id`,
      [clienteId, zonaId],
    );
    const [cotizacion] = await db.query(
      `INSERT INTO cotizaciones (solicitud_id, trabajador_id, monto_mano_obra, monto_estimado_total)
       VALUES ($1, $2, $3, $3) RETURNING id`,
      [solicitud.id, trabajadorId, precio],
    );
    const [servicio] = await db.query(
      `INSERT INTO servicios (solicitud_id, cotizacion_id, cliente_id, trabajador_id, estado, finalizado_en)
       VALUES ($1, $2, $3, $4, 'finalizado', NOW()) RETURNING id`,
      [solicitud.id, cotizacion.id, clienteId, trabajadorId],
    );
    serviciosCreados.push({ servicio: servicio.id, cotizacion: cotizacion.id, solicitud: solicitud.id });

    await db.query(
      `INSERT INTO resumen_financiero_servicio
         (servicio_id, monto_mano_obra, total_acordado, monto_anticipo, monto_saldo, monto_comision)
       VALUES ($1, $2, $2, $3, $2::numeric - $3::numeric, ROUND($2::numeric * 0.05, 2))`,
      [servicio.id, precio, anticipo],
    );
    await db.query(
      `INSERT INTO pagos (servicio_id, tipo, monto, metodo, destino, estado, registrado_por, confirmado_en)
       VALUES ($1, 'anticipo', $2, 'qr_simulado', 'plataforma', 'confirmado', $3, NOW())`,
      [servicio.id, anticipo, clienteId],
    );
    const [saldo] = await db.query(
      `INSERT INTO pagos (servicio_id, tipo, monto, metodo, destino, estado, registrado_por)
       VALUES ($1, 'saldo', $2::numeric - $3::numeric, 'efectivo', 'trabajador', 'reportado', $4) RETURNING id`,
      [servicio.id, precio, anticipo, clienteId],
    );
    await db.query(
      "INSERT INTO confirmaciones_pago (pago_id, usuario_id, tipo_confirmacion) VALUES ($1, $2, 'cliente_pago')",
      [saldo.id, clienteId],
    );
    return servicio.id as string;
  }

  const confirmarSaldo = (servicioId: string) =>
    http().put(`/pagos/${servicioId}/saldo/recepcion`).set(bearer(tokenTrabajador));

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    db = app.get(DataSource);

    clienteId = await registrar('Cliente e2e liquidación', tel(1), 'cliente');
    trabajadorId = await registrar('Trabajador e2e liquidación', tel(2), 'trabajador');
    otroTrabajadorId = await registrar('Otro trabajador e2e', tel(3), 'trabajador');
    adminId = await registrar('Administrador e2e', tel(4), 'cliente');
    await db.query(
      "INSERT INTO usuario_roles (usuario_id, rol_id) SELECT $1, id FROM roles WHERE codigo = 'ADMINISTRADOR'",
      [adminId],
    );

    const [zona] = await db.query("INSERT INTO zonas (nombre, tipo) VALUES ($1, 'zona') RETURNING id", [
      `zona-e2e-${sufijo}`,
    ]);
    zonaId = zona.id;
    for (const id of [trabajadorId, otroTrabajadorId]) {
      await db.query(
        `INSERT INTO perfiles_trabajador (usuario_id, zona_base_id, estado_verificacion, disponible, aprobado_en)
         VALUES ($1, $2, 'aprobado', TRUE, NOW())`,
        [id, zonaId],
      );
    }

    tokenCliente = await iniciarSesion(tel(1), 'cliente');
    tokenTrabajador = await iniciarSesion(tel(2), 'trabajador');
    tokenOtroTrabajador = await iniciarSesion(tel(3), 'trabajador');
    tokenAdmin = await iniciarSesion(tel(4), 'administrador');
  });

  afterAll(async () => {
    try {
      for (const { servicio, cotizacion, solicitud } of serviciosCreados) {
        await db.query('DELETE FROM liquidaciones WHERE servicio_id = $1', [servicio]);
        await db.query('DELETE FROM confirmaciones_pago WHERE pago_id IN (SELECT id FROM pagos WHERE servicio_id = $1)', [servicio]);
        await db.query('DELETE FROM pagos WHERE servicio_id = $1', [servicio]);
        await db.query('DELETE FROM resumen_financiero_servicio WHERE servicio_id = $1', [servicio]);
        await db.query('DELETE FROM historial_estados_servicio WHERE servicio_id = $1', [servicio]);
        await db.query('DELETE FROM servicios WHERE id = $1', [servicio]);
        await db.query('DELETE FROM cotizaciones WHERE id = $1', [cotizacion]);
        await db.query('DELETE FROM solicitudes_servicio WHERE id = $1', [solicitud]);
      }
      const ids = [clienteId, trabajadorId, otroTrabajadorId, adminId];
      await db.query('DELETE FROM usuario_roles WHERE usuario_id = ANY($1::bigint[])', [ids]);
      await db.query('DELETE FROM perfiles_trabajador WHERE usuario_id = ANY($1::bigint[])', [ids]);
      await db.query('DELETE FROM usuarios WHERE id = ANY($1::bigint[])', [ids]);
      await db.query('DELETE FROM zonas WHERE id = $1', [zonaId]);
    } finally {
      await app.close();
    }
  });

  describe('importe de la liquidación', () => {
    let servicioId: string;

    it('no existe liquidación antes de confirmar el saldo', async () => {
      servicioId = await servicioConSaldoReportado(1000, 250);
      expect(await filasDe(servicioId)).toHaveLength(0);
    });

    it('al confirmar el saldo crea una sola liquidación pendiente con el importe correcto', async () => {
      await confirmarSaldo(servicioId).expect(200);

      const filas = await filasDe(servicioId);
      expect(filas).toHaveLength(1);
      expect(filas[0]).toMatchObject({
        estado: 'pendiente',
        precio_final: '1000.00',
        anticipo_cobrado: '250.00',
        porcentaje_comision: '5.00',
        monto_comision: '50.00', // 5 % de 1000
        monto_transferir: '200.00', // 250 cobrados - 50 de comisión
        referencia_transferencia: null,
      });
    });

    it('repetir la confirmación del saldo no crea otra liquidación', async () => {
      await confirmarSaldo(servicioId).expect(200);
      expect(await filasDe(servicioId)).toHaveLength(1);
    });

    it('dos confirmaciones simultáneas dejan una sola liquidación', async () => {
      const otro = await servicioConSaldoReportado(400, 100);
      const respuestas = await Promise.all([confirmarSaldo(otro), confirmarSaldo(otro)]);
      expect(respuestas.map((r) => r.status)).toEqual([200, 200]);

      const filas = await filasDe(otro);
      expect(filas).toHaveLength(1);
      expect(filas[0]).toMatchObject({ monto_comision: '20.00', monto_transferir: '80.00' });
    });

    it('con decimales redondea la comisión a 2 decimales', async () => {
      const servicio = await servicioConSaldoReportado(333.33, 83.33);
      await confirmarSaldo(servicio).expect(200);
      const [fila] = await filasDe(servicio);
      expect(fila).toMatchObject({ monto_comision: '16.67', monto_transferir: '66.66' }); // 83.33 - 16.67
    });
  });

  describe('consulta del trabajador', () => {
    let liquidacionId: string;
    let servicioId: string;

    beforeAll(async () => {
      servicioId = await servicioConSaldoReportado(1000, 250);
      await confirmarSaldo(servicioId).expect(200);
      [{ id: liquidacionId }] = await filasDe(servicioId);
    });

    it('el trabajador ve su liquidación con el importe a recibir', async () => {
      const r = await http().get('/liquidaciones/me').set(bearer(tokenTrabajador)).expect(200);
      const suya = (r.body as { id: string }[]).find((l) => l.id === liquidacionId);
      expect(suya).toMatchObject({ estado: 'pendiente', monto_transferir: '200.00', servicio_id: servicioId });
    });

    it('el trabajador consulta el detalle de su liquidación', async () => {
      const r = await http().get(`/liquidaciones/${liquidacionId}`).set(bearer(tokenTrabajador)).expect(200);
      expect(r.body).toMatchObject({ id: liquidacionId, monto_comision: '50.00' });
    });

    it('otro trabajador no ve la liquidación ajena', async () => {
      await http().get(`/liquidaciones/${liquidacionId}`).set(bearer(tokenOtroTrabajador)).expect(404);
      const r = await http().get('/liquidaciones/me').set(bearer(tokenOtroTrabajador)).expect(200);
      expect((r.body as { id: string }[]).some((l) => l.id === liquidacionId)).toBe(false);
    });

    it('el cliente no puede consultar liquidaciones', async () => {
      await http().get('/liquidaciones/me').set(bearer(tokenCliente)).expect(403);
      await http().get(`/liquidaciones/${liquidacionId}`).set(bearer(tokenCliente)).expect(403);
    });

    it('sin token no se accede', async () => {
      await http().get('/liquidaciones/me').expect(401);
    });

    it('un identificador inválido responde 400', async () => {
      await http().get('/liquidaciones/abc').set(bearer(tokenTrabajador)).expect(400);
    });
  });

  describe('solo administración marca la liquidación como pagada', () => {
    let liquidacionId: string;
    let servicioId: string;

    beforeAll(async () => {
      servicioId = await servicioConSaldoReportado(1000, 250);
      await confirmarSaldo(servicioId).expect(200);
      [{ id: liquidacionId }] = await filasDe(servicioId);
    });

    const registrar = (token: string, referencia: unknown) =>
      http().put(`/liquidaciones/${liquidacionId}/transferencia`).set(bearer(token)).send({ referencia });

    it('el trabajador no puede registrar la transferencia', async () => {
      await registrar(tokenTrabajador, 'TRX-INTENTO-TRABAJADOR').expect(403);
    });

    it('el cliente no puede registrar la transferencia', async () => {
      await registrar(tokenCliente, 'TRX-INTENTO-CLIENTE').expect(403);
    });

    it('sin token no se puede registrar', async () => {
      await http().put(`/liquidaciones/${liquidacionId}/transferencia`).send({ referencia: 'X' }).expect(401);
    });

    it('tras los intentos no autorizados la liquidación sigue pendiente', async () => {
      const [fila] = await filasDe(servicioId);
      expect(fila.estado).toBe('pendiente');
      expect(fila.referencia_transferencia).toBeNull();
    });

    it('administración debe indicar una referencia válida', async () => {
      await registrar(tokenAdmin, '   ').expect(400);
      await registrar(tokenAdmin, undefined).expect(400);
      await registrar(tokenAdmin, 'x'.repeat(101)).expect(400);
    });

    it('administración registra la transferencia y la liquidación queda pagada', async () => {
      const r = await registrar(tokenAdmin, 'TRX-0001').expect(200);
      expect(r.body).toMatchObject({ estado: 'pagada', referencia_transferencia: 'TRX-0001', pagada_por: adminId });
      expect(r.body.pagada_en).toBeTruthy();
    });

    it('administración lista las liquidaciones y filtra por estado', async () => {
      const pagadas = await http().get('/liquidaciones?estado=pagada').set(bearer(tokenAdmin)).expect(200);
      expect((pagadas.body as { id: string }[]).some((l) => l.id === liquidacionId)).toBe(true);
      const pendientes = await http().get('/liquidaciones?estado=pendiente').set(bearer(tokenAdmin)).expect(200);
      expect((pendientes.body as { id: string }[]).some((l) => l.id === liquidacionId)).toBe(false);
      await http().get('/liquidaciones?estado=otra').set(bearer(tokenAdmin)).expect(400);
      await http().get('/liquidaciones').set(bearer(tokenTrabajador)).expect(403);
    });

    it('registrar de nuevo, aun con otra referencia, conserva la primera transferencia', async () => {
      const [antes] = await filasDe(servicioId);

      const r = await registrar(tokenAdmin, 'TRX-9999-DISTINTA').expect(200);
      expect(r.body.referencia_transferencia).toBe('TRX-0001');

      const filas = await filasDe(servicioId);
      expect(filas).toHaveLength(1);
      expect(filas[0].referencia_transferencia).toBe('TRX-0001');
      expect(new Date(filas[0].pagada_en).getTime()).toBe(new Date(antes.pagada_en).getTime());
    });

    it('dos registros simultáneos dejan una sola transferencia', async () => {
      const servicio = await servicioConSaldoReportado(600, 150);
      await confirmarSaldo(servicio).expect(200);
      const [{ id }] = await filasDe(servicio);

      const enviar = (referencia: string) =>
        http().put(`/liquidaciones/${id}/transferencia`).set(bearer(tokenAdmin)).send({ referencia });
      const [a, b] = await Promise.all([enviar('TRX-A'), enviar('TRX-B')]);

      expect([a.status, b.status]).toEqual([200, 200]);
      // Ambas respuestas informan la misma referencia: la que ganó.
      expect(a.body.referencia_transferencia).toBe(b.body.referencia_transferencia);
      const filas = await filasDe(servicio);
      expect(filas).toHaveLength(1);
      expect(filas[0].referencia_transferencia).toBe(a.body.referencia_transferencia);
    });
  });
});
