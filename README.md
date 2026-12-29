# The Library Quest

Seguimiento de lectura con forma de aventura RPG. Registrás hasta qué página llegaste y la aplicación lleva el avance, la racha, los XP, las misiones y el mapa.

Funciona entera en el navegador: sin servidor, sin cuentas y sin enviar datos a ningún lado. Se instala como aplicación y anda sin conexión después de la primera carga.

## Desarrollo

```bash
npm install
npm run dev        # servidor local
npm test           # motor, base de datos y backup
npm run build      # verifica tipos y genera dist/
npm run e2e        # recorre dist/ en el Chrome instalado (compilar antes)
```

Cada push a `main` corre las pruebas y publica `dist/` en la rama `gh-pages`.

## Cómo está armada

| Carpeta | Contenido |
|---|---|
| `src/domain` | Reglas puras: páginas, XP, racha, niveles, misiones, atributos, estadísticas. Sin navegador ni base de datos. |
| `src/db` | IndexedDB con Dexie, operaciones transaccionales, backup e importación. |
| `src/state` | Datos vivos y año seleccionado para la interfaz. |
| `src/components`, `src/pages` | Interfaz. El avatar es SVG; el mapa se modela en Blender (`tools/map`). |

**Se guardan hechos y se deriva el resto.** Libros, lecturas, sesiones, notas y citas son la fuente. XP y logros se recalculan en la misma transacción que cada cambio, y cada premio lleva un identificador que nombra su motivo (`daily:2027-03-04`, `finish:<lectura>`), por lo que no puede pagarse dos veces.

**Cada año es independiente.** XP, nivel, mapa, logros, metas y estadísticas arrancan de cero el 1 de enero. La biblioteca, el diario y la racha continúan.

## Personal Hub

Al abrir y después de cada cambio, la app deja en el navegador un resumen para [Personal Hub](https://alexevh.github.io/personal-hub/): sesiones, libros terminados, nivel y metas del año. No incluye notas, citas ni comentarios. El código está en `src/hub/`. Si el hub no existe o falla, la app funciona igual.

## Reglas

- **Día leído:** cinco páginas o más, sumando todas las sesiones.
- **XP del día, por el mayor tramo:** 5 págs. 10, 10 págs. 15, 20 págs. 25, 30 págs. 35, 50 págs. 50.
- **Libro terminado:** 100 XP, más 50 si estaba pendiente. Requiere al menos una sesión registrada.
- **Racha:** 100 XP cada siete días leídos. Una protección por semana (lunes a domingo) cubre un día perdido sin sumarlo.
- **Misiones:** opcionales. Apagar una conserva lo que ya dio.

## Cambiar la forma de los datos

Subir `SCHEMA_VERSION` en `src/domain/schema.ts`, agregar la conversión en `MIGRATIONS` de `src/db/backup.ts` para leer backups viejos y, si cambian tablas o índices, una nueva `version()` en `src/db/db.ts`.
