# Verumbra — portfolio de Alejandro Tiscar

Web personal publicada en <https://arennull.github.io>: un breve juego de fantasía dibujado con letras. Un dragón que siempre tiene respuesta apagó las almenaras del reino; el visitante, con una brasa que sabe decir «no lo sé», las vuelve a encender. Cada almenara se gana con una habilidad real de ingeniería de IA y con datos reales.

## Qué hay dentro

- **Un valle en 3D convertido en letras en tiempo real**: se camina con teclado, clic o dedo, y el mapa lleva a cualquier sitio desde el principio. Solo la cima pide tres fuegos.
- **Tu caballero**: antes de empezar se elige nombre, yelmo, arma, armadura, capa, emblema y juramento. Los personajes te llaman por tu nombre, cada almenara sube un nivel y desde el cuarto el arma arde. Se puede cambiar en cualquier momento.
- **Cinco pruebas**, una por almenara:
  - _Bosque de los Ecos_ (embeddings): se juntan dos palabras y sus vectores reales deciden lo cerca que caen del eco sin nombre.
  - _Archivo bajo la Montaña_ (RAG): elegir las páginas que respaldan una respuesta. Una vez encendido, admite preguntas libres.
  - _Torre de la Balanza_ (evaluación): búsqueda vectorial, por palabras e híbrida, medidas en vivo sobre la propia web.
  - _Ciudadela de los Gólems_ (agentes): dar a un gólem herramientas y límites en el orden correcto.
  - _La Forja_ (full stack): montar una pieza de extremo a extremo.
- **La cima**: un dragón que habla del autor. Hay que distinguir lo que sostiene el trabajo de lo que solo suena bien.
- **La crónica**: todos los proyectos con sus cifras y decisiones, el CV y una versión para imprimir. A un clic desde la portada, sin jugar.
- En tres idiomas, cada uno con su dirección: `/` (inglés), `/es/` (español) y `/jp/` (japonés). Sin backend y sin claves. La partida se guarda en el navegador; sonido y música, generados por código, apagados por defecto.
- Con movimiento reducido no hay vuelos de cámara ni destellos. Sin WebGL la historia se juega entera sobre un mapa de letras. Sin JavaScript se lee un resumen con proyectos y contacto.

## Cómo funciona

La escena se dibuja en pequeño con Three.js guardando color, profundidad y material. Después, por cada celda se toman seis muestras y se busca en una tabla precalculada la letra que mejor encaja por su forma. El caballero es un modelo articulado hecho por código, sin archivos ni animaciones externas, que pasa por el mismo proceso. Los demás personajes, el fuego y el dragón se escriben en la misma rejilla, con profundidad. Todo lo que hay que leer es HTML.

```
content/                 textos en los tres idiomas: historia, pruebas, runas, fragmentos, proyectos
scripts/build-brain.ts   vectoriza el contenido y escribe src/data/brain.json
src/engine/              motor ASCII: celdas, letras, materiales y capa de dibujo
src/world/               el valle: terreno, edificios, personajes, dragón, cámara
src/game/                reglas puras con tests: conjuros, balanza, gólems, forja, jefe, progreso
src/lib/                 búsqueda pura con tests: vectores, BM25, RRF, evaluación
src/ui/                  portada, diálogos, pruebas, mapa, crónica y sonido
src/art/                 los demás personajes, dibujados en archivos de texto
```

Los embeddings se calculan una vez, al ejecutar `npm run build:brain`, con el modelo multilingüe `paraphrase-multilingual-MiniLM-L12-v2` (384 dimensiones). Los vectores se cuantizan a 8 bits y se guardan en `src/data/brain.json`, que está en el repositorio: ni la CI ni el navegador descargan el modelo.

## Desarrollo

Requiere Node 22 o superior (la versión fijada está en `.nvmrc`).

```bash
npm install
npm run dev
```

| Comando                | Qué hace                                              |
| ---------------------- | ----------------------------------------------------- |
| `npm run dev`          | Servidor de desarrollo                                |
| `npm run build`        | Typecheck y build de producción en `dist/`            |
| `npm run lint`         | ESLint                                                |
| `npm run typecheck`    | TypeScript sin emitir                                 |
| `npm run test`         | Tests con Vitest                                      |
| `npm run format:check` | Comprueba el formato con Prettier                     |
| `npm run verify`       | lint + typecheck + test + build                       |
| `npm run build:brain`  | Regenera `brain.json` (descarga el modelo la 1.ª vez) |

### Cambiar el contenido

1. Edita los archivos de `content/`.
2. Ejecuta `npm run build:brain`.
3. Ejecuta `npm run test`. Los tests comprueban que `brain.json` corresponde al contenido y que cada pregunta preparada recupera los fragmentos que cita su respuesta.

## Despliegue

Cada push a `main` ejecuta `.github/workflows/deploy.yml`, que compila y publica `dist/` en GitHub Pages. En los ajustes del repositorio, Pages debe tener como origen «GitHub Actions».
