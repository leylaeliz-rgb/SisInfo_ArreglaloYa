import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { MetasTrabajadorTypeOrmRepository } from './metas.repository';

describe('MetasTrabajadorTypeOrmRepository', () => {
  it('guarda o actualiza una meta con una consulta SQL válida', async () => {
    const consulta = jest.fn().mockResolvedValue([{ meta_servicios: 12 }]);
    const modulo = await Test.createTestingModule({
      providers: [
        MetasTrabajadorTypeOrmRepository,
        { provide: DataSource, useValue: { query: consulta } },
      ],
    }).compile();
    const repositorio = modulo.get(MetasTrabajadorTypeOrmRepository);

    await expect(repositorio.guardar('42', 2026, 12, 12)).resolves.toBe(true);

    const [sql, parametros] = consulta.mock.calls[0];
    expect(sql).toContain('DO UPDATE SET meta_servicios = EXCLUDED.meta_servicios, actualizado_en = NOW()');
    expect(sql).not.toContain('//');
    expect(parametros).toEqual(['42', 2026, 12, 12]);
  });
});
