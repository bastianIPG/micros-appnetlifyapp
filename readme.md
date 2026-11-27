# Micro Dichato ⇄ Concepción

Web app (PWA) para ver cuándo sale la micro Dichato ⇄ Concepción según tu ubicación.

## Qué hace
- **Próxima micro** con cuenta regresiva y la siguiente lista de salidas.
- **Usa tu ubicación** para:
  - elegir la dirección automáticamente (cerca de Dichato → hacia Conce; cerca de Conce → hacia Dichato),
  - estimar **a qué hora pasa la micro por tu sector** (Tomé, Bellavista, Lirquén, Penco, Cosmito…),
  - decirte **a qué hora salir caminando** para alcanzarla.
- Detecta **lunes a viernes / sábado / domingo y festivos** (feriados de Chile 2026–2027).
- Tabla completa de horarios y mapa del recorrido.
- Se puede instalar en el celular y funciona sin internet (excepto el mapa).

## Probar en el computador
```bash
python3 -m http.server 8080
```
y abrir http://localhost:8080

## Usar en el celular
La ubicación del navegador solo funciona con **HTTPS**. Sube la carpeta a un hosting gratuito
(GitHub Pages, Netlify Drop, Cloudflare Pages) y abre el enlace en el celular; luego “Agregar a pantalla de inicio”.

## Editar horarios
Todos los horarios están en `data.js` (`HORARIOS`). El recorrido aproximado está en `RUTA`
y los feriados en `FESTIVOS`. La duración del viaje (75 min por defecto) se ajusta en la pestaña **Ajustes**.
