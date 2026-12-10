# Inkgrain · plumones y acuarela

© 2026 Samuel Alejandro Aguilar Martínez. Todos los derechos reservados. Ver `LICENCIA.txt`.

App web instalable (PWA). Funciona en computadora con tableta Huion, en iPad/Android con lápiz y sin internet una vez instalada.

## Archivos
- `index.html` – interfaz
- `app.js` – motor de dibujo (WebGL2, mezcla espectral de color)
- `boot.js` – aplica el tema antes de mostrar la página
- `lang.js` – textos en inglés (el español va dentro de la app)
- `LICENCIA.txt` – derechos reservados
- `SHA256SUMS.txt` – huellas para verificar que ningún archivo fue alterado
- `marca/` – símbolo en SVG e identidad gráfica
- `manifest.webmanifest`, `sw.js`, `icons/` – lo que la hace instalable y offline

## Instalar con doble clic (lo más fácil)
- **Windows:** descomprime `Inkgrain-Windows.zip` y da doble clic en `Inkgrain.exe`. Se abre Chrome o Edge con la ventana de instalación; pulsa *Instalar en este dispositivo*. No aparece ninguna consola. La primera vez, Windows puede mostrar «Windows protegió su PC» porque el programa no tiene firma comercial: *Más información → Ejecutar de todas formas*.
- **macOS:** descomprime `Inkgrain-macOS.zip`, arrastra `Inkgrain.app` a Aplicaciones y ábrela. La primera vez macOS la bloquea porque no está firmada por Apple: *Ajustes del Sistema → Privacidad y seguridad → Abrir de todos modos* (solo una vez).
- **Linux:** descomprime `Inkgrain-Linux.tar.gz` y ejecuta `sh instalar.sh` en esa carpeta. Crea el lanzador en el menú de aplicaciones y abre la ventana de instalación.

El lanzador sirve la app solo dentro de tu computadora (127.0.0.1, puerto 47615), no se conecta a internet y se cierra solo tras 20 minutos sin uso. Una vez instalada, Inkgrain abre desde su ícono sin necesitar el lanzador.

## Cómo publicarla (para abrirla en la tablet y en la PC)
**Opción recomendada: GitHub Pages (gratis)**
1. Crea un repositorio en GitHub (por ejemplo `inkgrain`).
2. En el repositorio pulsa **Add file → Upload files** y arrastra **todo el contenido** de esta carpeta de una sola vez, incluidas las carpetas `icons`, `lib` y `marca` (son menos de 30 archivos; GitHub acepta hasta 100 por carga). Pulsa **Commit changes**.
3. En el repo: **Settings → Pages → Source: Deploy from a branch → main / (root) → Save**.
4. En 1–2 minutos queda en `https://TU-USUARIO.github.io/inkgrain/`.
5. Abre esa dirección en la PC y en la tablet. La ventana de bienvenida te deja **Instalar** o **Usar en el navegador**.

**Probar solo en tu PC**
```
cd carpeta-de-la-app
python -m http.server 8000
```
y abre `http://localhost:8000`. (Abrir `index.html` con doble clic sí dibuja, pero no se puede instalar.)

## Instalar
- **Chrome / Edge en PC:** botón *Instalar en este dispositivo* o el ícono de instalar en la barra de direcciones.
- **iPad (Safari):** Compartir → *Agregar a pantalla de inicio*.
- **Android (Chrome):** menú ⋮ → *Instalar app*.

## Librería
Pestaña **Librería** (tecla Y). Diseños de Samuel Alejandro Aguilar Martínez, en acuarela, plumón y línea:
- **Personas (37), Vegetación (29: alzado y planta), Entorno (17: montañas y rocas), Cielos (12).** Elige uno y toca la hoja. Cada elemento tiene su tamaño real (persona 1.70 m, pino 12 m, roca 2 m); las montañas se miden por el ancho de la hoja y los cielos la cruzan completa. *1 metro =* fija la escala del dibujo y *Ajuste* agranda o achica. *Todos / Color / Línea* filtra la versión.
- **Materiales (10):** madera oscura y clara, piedra, teja, mármol, agua, vidrio, madera en corte, ladrillo y ladrillo en espiga. Con *Pincel* pintas el material; con *Contorno* trazas una figura y se rellena. La textura se arma con piezas al azar de la muestra (desplazadas, giradas o volteadas, con orillas suaves y cambios de tono), así nunca se ve igual ni repetida. Ladrillo, teja y espiga conservan sus hiladas; madera y vidrio, la dirección de la veta. *Escala*, *Ángulo* e *Intensidad* ajustan el resultado.
- **Míos:** *Importar imágenes* agrega tus dibujos (PNG, JPG o WEBP; uno por imagen, fondo blanco o transparente). *Guardar librería* descarga un `.inkgrain.json` y *Abrir librería* lo carga en otro equipo.

Todo se coloca con el motor de tinta: se mezcla con el papel y con lo dibujado, y se deshace en un paso. La librería se guarda en el dispositivo y funciona sin internet.

## Huion: presión en el navegador
1. Abre el **Huion Tablet driver** → pestaña del lápiz.
2. Activa **Windows Ink** (en Mac no hace falta).
3. Reinicia el navegador. En la pestaña **Trazo → Presión del lápiz** hay un recuadro para probar: si el trazo cambia de grosor, está funcionando.
4. Teclas rápidas sugeridas para los botones de la tableta: `Ctrl+Z` deshacer, `Ctrl+Y` rehacer, `[` / `]` tamaño, `B` biselada, `W` acuarela, `E` borrador, `Espacio` mover, `Shift` línea recta.
5. El botón lateral del lápiz (clic derecho) toma color. El extremo borrador del lápiz borra.

## Atajos
| Tecla | Acción |
|---|---|
| B P W A | Biselada, pincel, acuarela, agua |
| L K O | Estilógrafo 0.3, 0.5, marcador opaco |
| T V | Texto, transformar |
| E I H | Goma, cuentagotas, mover |
| D | Sacudir boronas |
| M | Sonido sí / no |
| Ctrl+A, Enter, Esc | Seleccionar todo, aplicar, cancelar transformación |
| [ ] | Tamaño de punta |
| 1–9 | Tinta 10–90 % |
| 0 | Ajustar a pantalla |
| Shift (mantener) | Línea recta (se alinea a verticales, horizontales y puntos de fuga) |
| Espacio (mantener) | Mover lienzo |
| G / R / Tab | Guías / enderezar giro / mostrar panel |
| Ctrl+Z, Ctrl+Y, Ctrl+S | Deshacer, rehacer, exportar PNG |

En tablet: 2 dedos = zoom, giro y mover · toque con 2 dedos = deshacer · 3 dedos = rehacer. Con lápiz, la palma no dibuja.

## Cómo mezcla el color
Cada tinta se guarda como densidad óptica en 12 bandas del espectro (400–700 nm). Al encimar capas las densidades se suman, igual que la tinta transparente real: amarillo + azul = verde, amarillo + rojo = naranja, rojo + azul = violeta. El agua y la acuarela húmeda mezclan el pigmento, no la luz.
El dibujo se guarda solo en el dispositivo (no se sube a ningún lado).

## Acuarela, goma y sonido
- **Papel húmedo:** después de pintar con acuarela o agua, la hoja queda mojada unos segundos (se nota un brillo). Si pintas encima, los colores se funden; cuando seca, se encima en capas. *Secado* controla cuánto tarda.
- **Escurrimiento:** con mucha *Agua* y *Escurrimiento*, el pigmento corre hacia abajo de la pantalla (si giras el lienzo, también cambia la dirección) y termina en una gota. Se deshace junto con su trazo.
- **Goma:** deja un rastro leve en el grano y suelta boronas. Sacúdelas con el botón de la barra inferior o la tecla D; no salen en el PNG.
- **Sonido:** roce de la punta según herramienta, velocidad, presión y papel. Se activa o apaga con el botón de bocina o la tecla M.
- **Idioma y tema:** pestaña *Ajustes* (o en la ventana de bienvenida). El papel conserva su color en ambos modos.

## Instalar en el escritorio (Windows, macOS, Linux)
- **Windows 10/11 (Chrome o Edge):** botón *Instalar en este dispositivo*. Queda en el menú Inicio; clic derecho en su ícono de la barra de tareas → *Anclar a la barra de tareas*. Para acceso directo en el escritorio: chrome://apps → clic derecho → *Crear accesos directos*.
- **macOS (Chrome o Edge):** igual; queda en Aplicaciones de Chrome. En el Dock: clic derecho → *Opciones* → *Mantener en el Dock*. **Safari 17+:** menú *Archivo* → *Agregar al Dock*.
- **Linux (Chrome, Chromium o Edge):** se crea un lanzador en el menú de aplicaciones (GNOME, KDE, Cinnamon…); desde ahí, *Agregar a favoritos* o arrastrar al panel.
- Clic derecho sobre el ícono instalado ofrece accesos directos: *Lienzo nuevo* y *Acuarela*.

## Verificar que los archivos no fueron alterados
Linux/macOS: `sha256sum -c SHA256SUMS.txt` · Windows (PowerShell): `Get-FileHash app.js -Algorithm SHA256` y compara con el archivo.
