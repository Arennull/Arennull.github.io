# Punto de partida

Lo que había antes de convertir el repositorio en un videojuego, medido el 27 de diciembre de 2026.

## Cómo recuperarlo

| Versión             | Etiqueta       | Commit    | Qué es                                                     |
| ------------------- | -------------- | --------- | ---------------------------------------------------------- |
| Portfolio publicado | `portfolio-v1` | `665de31` | Lo que servía <https://arennull.github.io> antes del juego |
| Verumbra            | `verumbra-v1`  | `912aa33` | Juego breve dibujado con letras (PR 23, sin fusionar)      |

```sh
git switch --detach portfolio-v1   # o verumbra-v1
npm ci && npm run dev
```

El juego sustituye al portfolio en la web desde que su rama entró en `main`.

## Diferencias con la auditoría del kit

El kit audita `main` (`665de31`). La rama de trabajo ya iba por `912aa33`, que cambia varias conclusiones:

| El kit dice                                           | Lo que había de verdad                                               |
| ----------------------------------------------------- | -------------------------------------------------------------------- |
| La escena es una ciudad en ASCII sin movimiento libre | Ya había un valle por el que se camina, con terreno puro y con tests |
| No hay personaje                                      | Había un caballero articulado hecho por código                       |
| Three.js con React Three Fiber                        | Three.js 0.187 directo, sin capa intermedia                          |

## Medidas de `verumbra-v1`

| Medida                               | Resultado   |
| ------------------------------------ | ----------- |
| Tests                                | 129 de 129  |
| Tipos y ESLint                       | Sin errores |
| JavaScript principal                 | 371,75 kB   |
| JavaScript del valle                 | 621,60 kB   |
| Modelos, texturas y sonidos externos | Ninguno     |

## Qué se conserva

Ideas y código reutilizados, reescritos para el juego nuevo: ruido y caminos del terreno, rutas por idioma, detección de movimiento reducido y la estructura de reglas puras con tests.

## Qué desaparece del juego

El motor de letras a pantalla completa, las pruebas de inteligencia artificial, el buscador, los proyectos, el CV y cualquier dato personal. Siguen en las dos etiquetas.
