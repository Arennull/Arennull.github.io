# Arennull

Un videojuego medieval en 3D que se juega en el navegador y se dibuja entero con letras ASCII. Este repositorio contiene su primer capítulo, _La baliza de Valdabruma_: entre 10 y 15 minutos, gratis, sin cuentas ni instalación.

La baliza de la colina lleva tres noches apagada. Su piedra tiene un guardián, y el guardián tiene un nombre que alguien grabó por partes a lo largo del camino. Se le puede vencer o se le puede llamar.

![La aldea de Valdabruma de noche, escrita con letras](docs/game/evidence/village.jpg)

## Jugar en local

Requiere Node 22 o superior (la versión fijada está en `.nvmrc`) y un navegador con WebGL2.

```bash
npm ci
npm run dev
```

El juego abre en `http://localhost:5173/` (inglés) y `http://localhost:5173/es/` (español).

| Acción           | Teclado               | Ratón           | Mando             |
| ---------------- | --------------------- | --------------- | ----------------- |
| Moverse, correr  | WASD o flechas, Mayús |                 | Palanca izquierda |
| Mirar            |                       | Mover           | Palanca derecha   |
| Usar, hablar     | E                     |                 | A                 |
| Atacar, bloquear | F, Q                  | Izquierdo, der. | X, LB             |
| Esquivar         | Espacio               |                 | B                 |
| Diario, pausa    | J, Esc                |                 | Select, Start     |

Todas las teclas se pueden cambiar en los ajustes. La partida se guarda sola en el navegador.

## Cómo está hecho

TypeScript, Vite, Three.js 0.187 y React solo para menús y textos. Sin servidor, sin claves y sin peticiones a otros sitios.

```
content/          diálogos, lugares e inscripciones, en español e inglés
src/game/         reglas puras con tests: misión, diálogo, duelo, guardado
src/world/        terreno, caminos, obstáculos, movimiento, cámara y animación; sin Three.js
src/stage/        lo que se ve: terreno, vegetación, agua, edificios, personajes, luz y las letras que lo escriben
src/engine/       teclado, ratón, mando, sonido y las letras propias de las inscripciones
src/app/          el juego en marcha: estados, ajustes, guardado y ambiente sonoro
src/ui/           menús, diario, diálogos e indicadores
scripts/assets/   descarga, comprobación y preparación de los recursos libres
e2e/              el capítulo jugado de principio a fin en un navegador de verdad
docs/game/        decisiones, mediciones, pruebas y estado de la entrega
```

La escena se calcula en 3D, con su luna, sus sombras y sus reflejos, y después cada celda de la pantalla elige su letra: por el material, por la luz que recibe y, en los bordes, por la forma. La hierba va aparte, a trazos finos.

La simulación va a 60 pasos por segundo, separada de la imagen: se comporta igual a 30 que a 200 fotogramas.

## Comandos

| Comando                | Qué hace                                          |
| ---------------------- | ------------------------------------------------- |
| `npm run dev`          | Servidor de desarrollo                            |
| `npm run build`        | Tipos y build de producción en `dist/`            |
| `npm run lint`         | ESLint                                            |
| `npm run typecheck`    | TypeScript sin emitir                             |
| `npm run test`         | Tests de reglas con Vitest                        |
| `npx playwright test`  | El capítulo entero en el navegador (con ventana)  |
| `npm run format:check` | Formato con Prettier                              |
| `npm run assets:fetch` | Descarga los originales libres y comprueba huella |

Las pruebas de navegador usan la tarjeta gráfica y abren una ventana. La primera vez: `npx playwright install`.

## Recursos y licencias

Los modelos, animaciones, sonidos y música son de dominio público (CC0); las tipografías, OFL. No se ha comprado nada. El detalle, con autor, enlace, licencia y huella, está en [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) y `licenses/`. El puente, las ruinas, la baliza, el guardián, las casas montadas, el terreno, el agua y las inscripciones están hechos para este juego.

## Versiones anteriores

El repositorio fue antes un portfolio y un juego breve dibujado con letras. Cómo recuperarlos: [docs/game/BASELINE.md](docs/game/BASELINE.md).

## Despliegue

Cada push a `main` ejecuta `.github/workflows/deploy.yml`, que publica `dist/` en GitHub Pages.
