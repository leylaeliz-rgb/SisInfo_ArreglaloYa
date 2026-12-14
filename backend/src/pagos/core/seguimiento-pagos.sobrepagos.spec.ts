import { PagoExcedeImporte } from './operaciones-pago';
import { calcularResumenPagos, validarNuevoPago } from './seguimiento-pagos';

describe('control de sobrepagos', () => {
  const pagos = [
    { tipo: 'anticipo', monto: '250.00', estado: 'confirmado' },
    { tipo: 'saldo', monto: '700.00', estado: 'reportado' },
  ];

  it('debe calcular Bs 50 pendientes cuando el total es Bs 1.000 y hay Bs 950 comprometidos', () => {
    expect(calcularResumenPagos('1000.00', pagos).pendiente).toBe('50.00');
  });

  it('debe permitir el pago exacto del saldo pendiente cuando no excede el total', () => {
    expect(() => validarNuevoPago('1000.00', pagos, '50.00')).not.toThrow();
  });

  it('debe rechazar el pago cuando supera el saldo pendiente por un centavo', () => {
    expect(() => validarNuevoPago('1000.00', pagos, '50.01')).toThrow(PagoExcedeImporte);
  });
});
