import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { OperacionesAdministracionTypeOrmRepository } from './operaciones.repository';

interface SuspensionesMock {
  repositorio: OperacionesAdministracionTypeOrmRepository;
  consulta: jest.Mock;
}

async function crearRepositorio(reincidencias: number, incidenciaExiste = true): Promise<SuspensionesMock> {
  const consulta = jest.fn();
  consulta.mockImplementation(async (sql: string, parametros: unknown[] = []) => {
    if (sql.includes('SELECT i.trabajador_id,i.motivo')) {
      return incidenciaExiste ? [{ trabajador_id: '22', motivo: 'Incumplimiento confirmado' }] : [];
    }
    if (sql.includes('SELECT COALESCE(MAX(numero_reincidencia)')) {
      return [{ reincidencias }];
    }
    if (sql.includes('INSERT INTO suspensiones_trabajador')) {
      return [{ id: '70', estado: 'activa', duracion_dias: parametros[3] }];
    }
    throw new Error('Consulta no contemplada en la prueba.');
  });
  const administrador = {
    transaction: async (operacion: (tx: { query: jest.Mock }) => Promise<unknown>) =>
      operacion({ query: consulta }),
  };
  const modulo = await Test.createTestingModule({
    providers: [
      OperacionesAdministracionTypeOrmRepository,
      { provide: DataSource, useValue: administrador },
    ],
  }).compile();
  return {
    repositorio: modulo.get(OperacionesAdministracionTypeOrmRepository),
    consulta,
  };
}

describe('suspensiones progresivas', () => {
  it('debe aplicar 1 día cuando se registra la primera reincidencia', async () => {
    const { repositorio } = await crearRepositorio(0);

    await expect(repositorio.aplicarSuspension('3', '14'))
      .resolves.toMatchObject({ duracion_dias: 1 });
  });

  it('debe aplicar 2 días cuando se registra la segunda reincidencia', async () => {
    const { repositorio } = await crearRepositorio(1);

    await expect(repositorio.aplicarSuspension('3', '14'))
      .resolves.toMatchObject({ duracion_dias: 2 });
  });

  it('debe aplicar 3 días cuando se registra la tercera reincidencia', async () => {
    const { repositorio } = await crearRepositorio(2);

    await expect(repositorio.aplicarSuspension('3', '14'))
      .resolves.toMatchObject({ duracion_dias: 3 });
  });

  it('debe aplicar 5 días cuando se registra la cuarta reincidencia', async () => {
    const { repositorio } = await crearRepositorio(3);

    await expect(repositorio.aplicarSuspension('3', '14'))
      .resolves.toMatchObject({ duracion_dias: 5 });
  });

  it('debe omitir la suspensión cuando no existe una incidencia confirmada', async () => {
    const { repositorio, consulta } = await crearRepositorio(0, false);

    await expect(repositorio.aplicarSuspension('3', '14')).resolves.toBeUndefined();
    expect(consulta).toHaveBeenCalledTimes(1);
  });
});
