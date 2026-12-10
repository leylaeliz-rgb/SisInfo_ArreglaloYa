# Liquidación manual al trabajador

La plataforma cobra el **anticipo** (25 %). El **saldo** se paga directamente al trabajador.
Cuando el servicio está finalizado y el trabajador confirma que recibió el saldo, se genera
**una sola liquidación pendiente**: lo que la plataforma debe transferir al trabajador.
Administración hace la transferencia por fuera del sistema y registra su referencia.

## Cálculo

| Campo | Fórmula |
|---|---|
| `precio_final` | `resumen_financiero_servicio.total_acordado` (incluye aumentos de precio aceptados) |
| `anticipo_cobrado` | suma de los pagos `anticipo` en estado `confirmado` y sin reversión |
| `monto_comision` | 5 % de `precio_final`, redondeado a 2 decimales |
| `monto_transferir` | `anticipo_cobrado − monto_comision`, nunca menor que 0 |

Ejemplo: precio final 1000, anticipo cobrado 250 → comisión 50 → **transferir 200**.

Todo el cálculo se hace en SQL con `NUMERIC` (sin decimales flotantes) y la tabla lo vuelve a
exigir con `CHECK`.

## Cuándo se crea

`RegistrarPagoService.ejecutar` llama a `LiquidacionesService.generarPendiente` después de una
acción `confirmar-saldo` (`PUT /pagos/:servicioId/saldo/recepcion`). Solo se crea si el servicio
está `finalizado` y el saldo está `confirmado`. Es idempotente: `UNIQUE (servicio_id)` y
`ON CONFLICT DO NOTHING` garantizan una sola liquidación aunque la confirmación se repita o se
envíe dos veces a la vez.

## Rutas

Todas exigen token (`Authorization: Bearer ...`). El permiso depende del **rol activo**.

| Método y ruta | Rol activo | Qué hace |
|---|---|---|
| `GET /liquidaciones/me` | trabajador | Lista sus liquidaciones. Filtro opcional `?estado=pendiente\|pagada` |
| `GET /liquidaciones` | administrador | Lista todas. Filtro opcional `?estado=pendiente\|pagada` |
| `GET /liquidaciones/:id` | trabajador (solo la suya) o administrador | Detalle de una liquidación |
| `PUT /liquidaciones/:id/transferencia` | administrador | Registra la referencia y la marca `pagada` |

### `PUT /liquidaciones/:id/transferencia`

Cuerpo: `{ "referencia": "TRX-0001" }` (texto de 1 a 100 caracteres).

**Repetir el registro conserva una sola transferencia:** si la liquidación ya estaba pagada, no se
modifica y se devuelve la original (con su primera referencia, aunque se envíe otra). Dos
peticiones simultáneas también dejan una sola.

### Respuesta de una liquidación

```json
{
  "id": "7",
  "servicio_id": "5",
  "trabajador_id": "10",
  "moneda": "BOB",
  "precio_final": "1000.00",
  "anticipo_cobrado": "250.00",
  "porcentaje_comision": "5.00",
  "monto_comision": "50.00",
  "monto_transferir": "200.00",
  "estado": "pendiente",
  "referencia_transferencia": null,
  "pagada_por": null,
  "pagada_en": null,
  "creada_en": "2026-12-09T21:53:44.729Z"
}
```

Los importes son texto para no perder decimales.

### Códigos de respuesta

| Código | Cuándo |
|---|---|
| 200 | Correcto |
| 400 | Id inválido, `estado` distinto de `pendiente`/`pagada`, o referencia vacía o de más de 100 caracteres |
| 401 | Falta el token o venció |
| 403 | El rol activo no corresponde (por ejemplo, un cliente consulta, o un trabajador intenta registrar la transferencia) |
| 404 | La liquidación no existe o no es del trabajador que la pide |

## Base de datos

`database/scripts/09_liquidaciones.sql` crea la tabla `liquidaciones` con `UNIQUE (servicio_id)`,
`CHECK` de la fórmula y `CHECK` que obliga a que una liquidación `pagada` tenga referencia,
responsable y fecha.

## Pruebas

`backend/test/liquidaciones.e2e-spec.ts` usa la base de datos de `backend/.env`:

```powershell
cd backend
npm run test:e2e -- liquidaciones
```

Verifica: el importe, una sola liquidación al repetir o confirmar a la vez, que el trabajador
consulta la suya y no la ajena, que solo administración la marca pagada, y que repetir el
registro conserva una sola transferencia.

## Limitaciones conocidas

- Si el precio sube después del anticipo y la comisión supera el anticipo cobrado, `monto_transferir`
  queda en 0; la diferencia de comisión no se registra en esta versión.
- Los servicios cuyo saldo se confirmó antes de esta funcionalidad no tienen liquidación.
- La liquidación se crea en una transacción aparte, justo después de confirmar el saldo. Si esa
  segunda parte fallara, repetir `PUT /pagos/:servicioId/saldo/recepcion` la genera.
