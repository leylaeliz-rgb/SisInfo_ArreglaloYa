import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AdjuntoNoPermitido } from '../core/adjuntos.repository';
import { AdjuntosTypeOrmRepository } from './adjuntos.repository';

async function crearRepositorio(totalFotos: number) {
  const consulta = jest.fn();
  consulta.mockImplementation(async (sql: string) => {
    if (sql.includes('SELECT id FROM solicitudes_servicio')) return [{ id: '55' }];
    if (sql.includes('COUNT(*)::int')) return [{ total: totalFotos }];
    if (sql.includes('INSERT INTO fotografias_solicitud')) return [{ id: '81' }];
    return [];
  });
  const baseDatos = {
    transaction: async (operacion: (tx: { query: jest.Mock }) => Promise<unknown>) =>
      operacion({ query: consulta }),
  };
  const modulo = await Test.createTestingModule({
    providers: [
      AdjuntosTypeOrmRepository,
      { provide: DataSource, useValue: baseDatos },
    ],
  }).compile();
  return {
    repositorio: modulo.get(AdjuntosTypeOrmRepository),
    consulta,
  };
}

describe('límite de fotografías por solicitud', () => {
  it('debe guardar la quinta foto cuando ya existen cuatro', async () => {
    const { repositorio, consulta } = await crearRepositorio(4);

    await expect(repositorio.guardar(
      'solicitudes', '55', '8', 'quinta.jpg', 'image/jpeg', Buffer.from('imagen'),
    )).resolves.toMatchObject({ nombre: 'quinta.jpg' });
    expect(consulta).toHaveBeenCalledWith(
      'SELECT COUNT(*)::int AS total FROM fotografias_solicitud WHERE solicitud_id=$1',
      ['55'],
    );
  });

  it('debe rechazar una sexta foto cuando ya existen cinco', async () => {
    const { repositorio, consulta } = await crearRepositorio(5);

    await expect(repositorio.guardar(
      'solicitudes', '55', '8', 'sexta.jpg', 'image/jpeg', Buffer.from('imagen'),
    )).rejects.toBeInstanceOf(AdjuntoNoPermitido);
    expect(consulta).not.toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO fotografias_solicitud'),
      expect.anything(),
    );
  });
});
