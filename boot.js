/* Inkgrain v2.0 · © 2026 Samuel Alejandro Aguilar Martínez. Todos los derechos reservados.
   Aplica el tema guardado antes de pintar la página (evita un destello). */
try { var t = localStorage.getItem('inkgrain.theme'); t = t ? JSON.parse(t) : 'dark';
  if (t === 'auto') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = t; } catch (e) { }
