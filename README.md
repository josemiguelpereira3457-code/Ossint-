# Privacy OSINT v1.0 — base inicial

## Qué incluye
- PWA instalable y diseño adaptable a móvil.
- Dashboard y navegación lateral.
- Catálogo de módulos con activación/desactivación local.
- Investigaciones y espacios de trabajo guardados en el navegador.
- ULTRA USER / ULTRA INFRA como flujo de preparación (no ejecuta consultas externas todavía).
- Exportación de expedientes en JSON, TXT, CSV y PDF mediante impresión del navegador.
- Exportación e importación de copias de seguridad JSON.
- Caché básica para abrir la interfaz sin conexión.

## Cómo probar
1. Extrae el ZIP.
2. Publica la carpeta en un hosting HTTPS (por ejemplo GitHub Pages) o sírvela desde un servidor local.
3. Abre `index.html` para una vista preliminar; las funciones PWA/service worker requieren HTTPS o localhost.
4. En Android, abre la URL en Chrome y usa el menú > Instalar aplicación / Añadir a pantalla principal.

## Importante
Esta es la primera base funcional de interfaz y almacenamiento local. Todavía no consulta servicios OSINT reales ni ejecuta `privacy.sh`.
La integración Termux requiere diseñar e implementar un puente local autenticado y limitado a operaciones explícitas; no se permite ejecución arbitraria de comandos desde la PWA.
Usar únicamente con información pública y activos propios o autorizados.
