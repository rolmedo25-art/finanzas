# Finanzas Personales — app web instalable (MVP)

App de finanzas personales para iPhone, instalable desde Safari. Los datos se guardan solo en el teléfono (IndexedDB); el hosting solo entrega el código, que no contiene datos personales.

## Qué incluye el MVP

- **Inicio:** flujo libre hasta el sueldo, tope del mes con proyección, límites por categoría, deuda con interés, cuotas por facturar y próximos pagos.
- **Cargar:** gasto, ingreso o transferencia; categoría sugerida por reglas de comercio (aprende tus correcciones); "Pagar ya desde la caja de ahorro"; compras en cuotas; reintegros; etiquetas; **gastos fijos** (Más › Gastos fijos: préstamos, clubes, aportes) que quedan fuera del tope mensual; al cargar un gasto se elige a qué gasto fijo corresponde; pagos de tarjeta con nombre "Pago TC Banco Tarjeta" desde la cuenta que elijas.
- **Cuentas:** cada cuenta y tarjeta se muestra con su banco y un punto de color (Itaú naranja, GNB verde, Sudameris rojo, Continental azul).
- **Movimientos:** por mes, con búsqueda y filtros; tocar un movimiento para editarlo o eliminarlo.
- **Deudas:** tarjetas (por pagar y cuotas por facturar) y préstamos con cuotario generado (sistema francés, con meses de solo interés), capital pagado, interés devengado y registro de cada cuota.
- **Cierre mensual:** sueldo, conciliación con ajustes visibles, valor del fondo mutuo, revisión de tarjetas, aportes de ahorro, foto del mes y respaldo.
- **Más:** cuentas y saldos iniciales, gastos fijos (con reintegro y pago de tarjeta automático), presupuesto, ratios con su ficha, respaldo/restauración, importación del historial, exportación CSV y recordatorios para el Calendario (.ics).

La app arranca vacía: cuentas, préstamos, cuotas, recurrentes y presupuesto se cargan desde el teléfono.

## Publicar en GitHub Pages (una sola vez)

1. Crea un repositorio en GitHub (con una cuenta gratuita debe ser público).
2. Sube esta carpeta al repositorio, en la rama `main`.
3. En el repositorio: Settings › Pages › Source: **GitHub Actions**.
4. Cada vez que se sube un cambio, la app se publica sola en `https://<usuario>.github.io/<repositorio>/`.

## Instalar en el iPhone

1. Abre el enlace en **Safari**.
2. Compartir › **Agregar a inicio**.
3. Abre la app desde el ícono (no desde Safari) para que el almacenamiento quede asociado a la app.
4. En Más › Respaldo y datos: **Agregar recordatorios al Calendario** y **Crear respaldo ahora**.

## Desarrollo

```
npm install
npm run dev            # desarrollo
npm run build          # app instalable en dist/
npm run build:preview  # un solo HTML de prueba (datos en memoria) en dist-preview/
```

Stack: React + TypeScript + Vite, Dexie (IndexedDB), vite-plugin-pwa.
