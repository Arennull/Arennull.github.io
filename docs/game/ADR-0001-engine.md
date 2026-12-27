# ADR-0001 — Motor: Three.js 0.187

Fecha: 2026-12-27 · Estado: aceptada

## Decisión

El juego se construye con **Three.js 0.187.x** sobre WebGL2. La simulación no depende de él: `src/game` y `src/world` son TypeScript puro y el motor solo aparece en `src/stage`.

La versión se fija en 0.187. La 0.188 retira la oclusión ambiental para WebGL y no aporta nada que el juego use.

## Cómo se comparó

Dos prototipos con la misma escena, los mismos modelos y la misma ruta: terreno, dos casas, puente, río, unas 20.000 matas con viento, 4 modelos de árbol, sol con sombras, dos farolas, oclusión ambiental, niebla baja, personaje animado con colisión, sonido posicional y una piedra con runas. Viven fuera del repositorio y se descartan.

- **Equipo:** Ryzen 9 5900X, Radeon RX 7800 XT, Windows 11, Chromium con ventana, ANGLE D3D11.
- **Método:** build de producción, 1920 × 1080, sin límite de refresco, 15 s de calentamiento y 60 s de medida, tres pasadas seguidas de cada uno, sin nada más usando la gráfica.

| Medida                                   | Babylon.js 9.40 (1 / 2 / 3) | Three.js 0.187 (1 / 2 / 3) |
| ---------------------------------------- | --------------------------- | -------------------------- |
| Fotogramas por segundo, media            | 295 / 299 / 294             | 683 / 666 / 595            |
| p50, ms                                  | 1,6 / 1,5 / 1,6             | 1,2 / 1,3 / 1,6            |
| p95, ms                                  | 16,5 / 16,7 / 16,6          | 3,2 / 3,0 / 2,5            |
| p99, ms                                  | 36,4 / 36,4 / 36,4          | 3,8 / 3,7 / 3,4            |
| Fotogramas de más de 22 ms               | 666 / 652 / 687             | 0 / 0 / 1                  |
| Llamadas de dibujo                       | 245 / 244 / 244             | 259 / 260 / 260            |
| Triángulos, todas las pasadas            | 4,8 M                       | 1,4 M                      |
| Memoria JS, MB                           | 115 / 114 / 110             | 34 / 34 / 34               |
| Descarga, MiB                            | 9,21                        | 5,69                       |
| Errores de consola · peticiones externas | 0 · 0                       | 0 · 0                      |

**Límites de la medida.** No son dos motores en abstracto, sino dos prototipos hechos en poco tiempo. El de Babylon dibuja más geometría: usa sombras en cascada, y el de Three un solo mapa. Los tirones de Babylon son estables entre pasadas, pero no se ha buscado su causa. No se ha medido un equipo modesto, un móvil ni WebGPU: NOT RUN.

## Matriz del kit

| Criterio                                        | Peso | Babylon.js | Three.js | Por qué                                                                                                |
| ----------------------------------------------- | ---: | ---------: | -------: | ------------------------------------------------------------------------------------------------------ |
| Calidad visual y libertad de shaders y glifos   | 25 % |          4 |        5 | Imagen parecida. En Babylon los parches de shader fallaron en silencio y hubo que corregir su oclusión |
| Rendimiento medido                              | 25 % |          3 |        5 | Tabla anterior                                                                                         |
| Movimiento, animación, físicas, audio y niveles | 20 % |          5 |        3 | Babylon trae controlador de personaje, físicas y adaptación de animaciones                             |
| Plataforma y distribución                       | 15 % |          4 |        5 | 3,5 MiB menos de descarga                                                                              |
| Migración y mantenimiento                       | 10 % |          3 |        5 | El repositorio ya usaba Three.js                                                                       |
| Herramientas y depuración                       |  5 % |          5 |        3 | El inspector de Babylon es mejor                                                                       |
| **Total**                                       |      |   **3,90** | **4,50** |                                                                                                        |

La ventaja de Babylon en movimiento y físicas pesa menos de lo que parece: el control del personaje, las colisiones y la cámara del juego ya son código propio con tests, y el capítulo no necesita física de cuerpos rígidos.

**Godot** no se midió: la plataforma elegida es el navegador, y su motor ocupa por sí solo una parte grande del límite de carga.

## Consecuencias

- Hay que escribir a mano la mezcla de animaciones, la capa, las partículas y los niveles de detalle.
- Las sombras usan `SunLight` (dos cascadas), incluida en los complementos de Three.js.
- Los cambios de shader se hacen con `onBeforeCompile` y dependen del texto interno de Three.js. Al subir de versión hay que revisar `src/stage`.
- No hace falta ninguna dependencia nueva.
