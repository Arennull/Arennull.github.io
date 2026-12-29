# Entrega — La baliza de Valdabruma

Primer capítulo de Arennull. 27 de diciembre de 2026, rama `game/medieval-foundation`.

- **Motor:** Three.js 0.187 sobre WebGL2, elegido midiendo ([ADR-0001](ADR-0001-engine.md)).
- **Arrancar:** `npm ci` y `npm run dev`. En español, <http://localhost:5173/es/>.
- **Volver atrás:** etiquetas `portfolio-v1` y `verumbra-v1` ([BASELINE](BASELINE.md)).
- **Publicado** desde `main` en <https://arennull.github.io>, en lugar del portfolio.

## Qué se puede jugar

El capítulo entero, de la portada a los créditos: llegar a la aldea, hablar con Mara y con Edric, entrar en el taller, calcar tres inscripciones, cruzar el río, subir a las ruinas, resolver el encuentro con el guardián peleando o diciendo su nombre, encender la baliza y volver. Se puede hacer en cualquier orden y sin hablar con nadie. Guardado automático, diario con mapa, ajustes, español e inglés.

|                                     |                                       |
| ----------------------------------- | ------------------------------------- |
| ![La aldea](evidence/village.jpg)   | ![El puente](evidence/river.jpg)      |
| ![El taller](evidence/workshop.jpg) | ![El mirador](evidence/lookout.jpg)   |
| ![Las ruinas](evidence/ruins.jpg)   | ![El guardián](evidence/naming.jpg)   |
| ![El diario](evidence/journal.jpg)  | ![Los ajustes](evidence/settings.jpg) |

## Pruebas

Equipo: Ryzen 9 5900X, Radeon RX 7800 XT, Windows 11, Node 24. PASS exige haberlo ejecutado.

| ID  | Prueba                      | Estado       | Evidencia                                                                                                                                                     |
| --- | --------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q01 | Instalación y build limpios | PASS         | Clon nuevo de `26add1f`: `npm ci`, formato, lint, 87 tests y build sin errores                                                                                |
| Q02 | Pantalla de título          | PASS         | Nueva partida, continuar, ajustes, créditos y foco, solo con teclado (`e2e/menus.spec.ts`)                                                                    |
| Q03 | Movimiento y colisiones     | PASS         | Barrido de 1.132 plantas, todos los edificios a la carrera, puente y orillas (`traps.test.ts`). Simulación fija a 60 pasos                                    |
| Q04 | Cámara                      | PASS         | Muros, techo y suelo con tests; pantalla estrecha y movimiento reducido en navegador                                                                          |
| Q05 | Mundo                       | PASS         | Aldea, taller, río, bosque, mirador y ruinas recorridos en cada partida de prueba                                                                             |
| Q06 | Materiales y luz            | PASS         | Noche de luna, escrita con letras; tras encender la baliza su haz cruza el cielo. Capturas de cada lugar. Sin ciclo de día y noche                            |
| Q07 | Letras talladas             | PASS         | Ancladas a piedras, altar y guardián, con profundidad real. Revisión visual en capturas. Desde el 29 de diciembre las escribe el propio alfabeto de la imagen |
| Q08 | Sonido                      | PASS técnico | Pasos por superficie, río y fuego por cercanía, interior, silencio y cuatro volúmenes. Picos de hasta −14 dB, sin saturar. **Escucha humana: NOT RUN**        |
| Q09 | Misión                      | PASS         | Los dos finales jugados enteros, uno sin hablar con nadie. Los tests recorren los órdenes posibles                                                            |
| Q10 | Inventario                  | PASS         | Recogida única, uso y recarga sin duplicar (tests)                                                                                                            |
| Q11 | Guardado                    | PASS         | Continuar, recargar a mitad, guardado dañado, versión más nueva y almacenamiento bloqueado. Clave propia                                                      |
| Q12 | Pausa y ciclo de vida       | PASS         | Perder el foco para el juego y suelta las teclas; recarga; guardar y salir                                                                                    |
| Q13 | Accesibilidad               | PASS         | Capítulo completo solo con teclado, teclas configurables, foco visible, movimiento reducido y todo el diálogo en texto. Sin auditoría con lector de pantalla  |
| Q14 | Calidades y fallos          | PASS         | Ligera, normal, alta y automática; sin WebGL 2 y sin archivos se explica y se puede reintentar                                                                |
| Q15 | Sin conexión                | PASS         | Se corta la red tras cargar y se termina el capítulo. Ninguna petición a otros sitios                                                                         |
| Q16 | Limpieza del portfolio      | PASS         | Búsqueda en `dist/`, `src/`, `content/` y `public/`: ni CV, ni correo, ni proyectos                                                                           |
| Q17 | Licencias                   | PASS         | 35 recursos CC0 con huella y 7 paquetes con licencia libre; avisos accesibles desde los créditos                                                              |
| Q18 | Rendimiento                 | PASS         | Tabla siguiente, en un solo equipo. **PC modesto: NOT RUN**                                                                                                   |
| Q19 | Estabilidad                 | PASS         | 20 minutos y seis partidas: memoria entre 62 y 87 MB sin crecer, ningún error ni aviso                                                                        |
| Q20 | Jugadora o jugador nuevo    | NOT RUN      | Falta que lo juegue alguien que no lo conozca                                                                                                                 |

Las pruebas de navegador son 11 por navegador: dos partidas completas y nueve de menús, guardado y fallos. Chromium, Firefox y WebKit: en los tres pasan las 11. En WebKit, la del mando falló a ratos porque pulsaba en el mismo instante en que aparecía la portada; ahora espera, y pasa 12 de 12.

### Rendimiento

1920 × 1080, sin límite de refresco, ocho lugares andando 5 s en cada uno. Se da el peor lugar.

| Calidad              | Fotogramas por segundo | p50, ms | p95, ms | p99, ms | Fotogramas de más de 22 ms |
| -------------------- | ---------------------- | ------- | ------- | ------- | -------------------------- |
| Ligera               | 300–435                | 3,2     | 4,4     | 5,6     | 0                          |
| Normal, tres pasadas | 161–241                | 6,2     | 7,5     | 10,4    | 0                          |
| Alta                 | 150–208                | 6,7     | 8,2     | 12,1    | 0                          |

- **Presupuesto:** p95 de 22 ms como mucho y 25 MiB de carga. Cumplido.
- **Carga inicial:** 16,1 MiB. Con una conexión simulada de 25 Mb/s, la portada tarda 10,3 s la primera vez y 1,9 s las siguientes. Medido antes de los últimos arreglos, que no cambian los recursos.
- **Tirones:** encender la baliza paraba la imagen 5,9 s. Ahora el peor fotograma de la escena es de 12 ms.

## Aspecto de letras

Desde el 29 de diciembre de 2026 (rama `game/ascii`) la imagen se escribe con caracteres ASCII, en lugar del aspecto pintado anterior. Historia, mandos, cámara y guardado no cambian.

- **Cómo funciona:** la escena se dibuja en 3D y cada punto anota de qué material es. Después, cada celda elige su letra por el material, la luz y, en los bordes, la forma. La hierba va a trazos finos y el agua refleja lo que se ve y hace ondas alrededor de quien vadea.
- **Límite conocido:** el agua solo refleja lo que está en pantalla.
- **Pruebas repetidas con este aspecto:** las 11 de navegador (dos partidas completas y nueve de menús) en Chromium, Firefox y WebKit. Pasan todas.
- **Rendimiento:** la tabla de arriba es del aspecto anterior. Con letras, en el mismo equipo y a 1920 × 1080, cuatro lugares andando 2 s en cada uno:

| Calidad | Fotogramas por segundo | p50        | p95         | p99         |
| ------- | ---------------------- | ---------- | ----------- | ----------- |
| Ligera  | 301–430                | 2,2–3,2 ms | 3,2–4,5 ms  | 3,8–5,1 ms  |
| Normal  | 193–302                | 3,2–5,0 ms | 4,3–7,1 ms  | 6,1–9,0 ms  |
| Alta    | 155–206                | 4,8–6,1 ms | 6,1–13,0 ms | 7,4–15,5 ms |

En una pantalla de doble densidad, el p95 llega a 6,0 ms en ligera, 10,2 ms en normal y 14,2 ms en alta. No se ha probado en un equipo modesto.

La estabilidad de 20 minutos (Q19) y el tiempo de carga no se han vuelto a medir.

## Recursos y coste

Modelos y animaciones de Quaternius, sonidos de BigSoundBank y Kenney y música de RandomMind, todo CC0. Tipografías OFL. Puente, ruinas, baliza, taller, piedras, guardián, terreno, agua y letras son propios. **Coste: 0 €**, sin cuentas ni servicios.

## Desviaciones del kit

- **WebGPU:** no se ofrece. WebGL2 cumple el presupuesto y funciona en los tres navegadores.
- **Móvil:** se ve bien, pero no hay controles táctiles; la portada avisa de que hace falta teclado o mando.
- **Idiomas:** español e inglés. El japonés queda para más adelante.
- **Clima y hora:** una noche fija que cambia con la historia, sin lluvia ni ciclo de día y noche.
- **Diálogos:** en texto, sin voces.

## Pendiente

- Jugarlo y escucharlo: diversión, dificultad del combate y mezcla de sonido solo se pueden juzgar a mano.
- Probarlo en un equipo modesto y con un mando físico; el mando se ha probado simulado.
- La CI no ejecuta las pruebas de navegador, que necesitan gráfica y ventana.
- El juego completo: este es el primer capítulo.
