# Faroles

Juego de lógica: coloca faroles para iluminar todo el barrio sin que se alumbren entre sí. Basado en el puzle clásico Akari, con espejos, reto diario y niveles generados sin fin, siempre con solución única.

Cada push a `main` se publica en Vercel.

TypeScript sin framework. Necesita Node 24.

```sh
npm install
npm run dev     # http://localhost:5173, recarga al guardar
npm test
npm run build   # genera dist/index.html
```

La app Android usa Capacitor y necesita JDK 21 y el SDK de Android: `npm run android` genera `android/app/build/outputs/apk/debug/app-debug.apk`.

- `src/engine.ts`: reglas, solver y generador
- `src/game.ts`, `src/tutorial.ts`: interfaz y lecciones
- `api/runs.ts`: recibe las partidas de prueba (necesita `DATABASE_URL`)
- `db/`, `tools/db.ts`: esquema e informes

Las skills de `.claude/skills` son de [gamedev-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills), con licencia Apache 2.0.


## Barrios
Cada 20 niveles cambia el mundo. El dibujo está en `src/art.ts` y el mapa en `src/mapa.ts`: para añadir uno, crea otro `World` (cielo, casas, luz y colores) y ponlo en `WORLDS`. `test/barrios.test.ts` comprueba que se lea bien.

## Publicar una versión de la app

1. Sube `version` en `package.json` y añade su sección en `CHANGELOG.md`.
2. Haz commit y ejecuta `npm run release`.

Compila el APK, lo sube a GitHub Releases y actualiza la lista de https://faroles.nicogilbert.es/android.

La web tiene tres páginas: `/` (presentación), `/jugar` (el juego) y `/android` (descargas). La app se genera desde `dist-app/`, que solo contiene el juego.

## Avisos

- **Al abrir el juego:** `avisos.json` se genera solo. La versión nueva sale de `releases.json`. Para mandar un mensaje, rellena `src/aviso.json` con un `id` distinto cada vez y publica la web.
- **Recordatorios del móvil:** reto diario y vuelta al barrio (`src/avisos.ts`). Son opcionales y a hora aproximada.
- **Aviso de versión nueva:** `npm run release` lo envía al terminar, a quien tenga «Novedades». Necesita una cuenta de servicio de Firebase en `~/.config/faroles-push/cuenta.json` (permisos 600, nunca en el repo). `npm run avisar -- --probar` comprueba la conexión sin enviar nada.
- **Push:** solo se incluye si existe `android/app/google-services.json` (no está en el repo). Se envía desde la consola de Firebase, con el dato opcional `go=reto` para abrir el reto.
