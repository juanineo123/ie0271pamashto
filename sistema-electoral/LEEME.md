# Sistema Electoral Escolar

Sistema de votación para elecciones escolares (municipio escolar, delegados, etc.).
Funciona **sin internet**, en cualquier PC con Chrome, Edge o Firefox, y los datos se guardan solo en esa PC.

## Cómo abrirlo

- **Desde una USB o una carpeta:** copia la carpeta `sistema-electoral` completa y abre `index.html` con doble clic.
- **Desde el sitio web del colegio:** sube la carpeta completa al sitio y enlaza `sistema-electoral/index.html`.

No uses el modo privado o de invitado del navegador: al cerrarlo se borran los votos.

## Antes de la elección (PC principal)

1. Abre el sistema y elige **«Configurar un colegio nuevo»**.
2. Completa los 7 pasos: colegio, elección, listas, comité electoral, seguridad, nombre de la mesa y resumen.
   - **PIN del comité:** abre el panel (resultados, cierre de mesa, actas). Solo lo conoce el comité.
   - **Clave de mesa:** la escribe el miembro de mesa después de cada voto para habilitar al siguiente alumno.
   - Marca «asistencia técnica de la ONPE» **solo si la ONPE realmente apoya** la elección de tu colegio.
3. En el panel pulsa **«Exportar para otras PCs»** y guarda el archivo en una USB.
   Ese archivo contiene el PIN y la clave cifrados: guárdalo solo en la USB del comité.

## En cada PC de votación

1. Abre el sistema y elige **«Unir esta PC a una elección»**. Carga el archivo de configuración.
2. Ponle un nombre de mesa distinto a cada PC (por ejemplo: «Mesa 02 · Aula 4.° A»).

## El día de la elección

1. En el panel, pulsa **«Abrir mesa»**. La PC pasa a la urna en pantalla completa.
2. Cada alumno elige su opción y confirma. La urna queda bloqueada (aunque se recargue la página)
   hasta que el miembro de mesa escriba la **clave de mesa**.
3. Para volver al panel, usa **«Acceso del comité»** (abajo) e ingresa el PIN.
   Mientras la mesa está abierta nadie ve resultados parciales, ni siquiera el comité.
4. Cada cierto tiempo descarga un **respaldo** desde el panel a una USB.

## Al terminar

1. En cada PC: **«Cerrar mesa»** (escribe CERRAR). Se descarga automáticamente el acta de la mesa (`acta-….json`).
   Imprime también el **acta de la mesa en PDF** y que el comité la firme.
2. En la PC principal: **«Agregar actas»** con los archivos de todas las mesas y pulsa **«Acta general (PDF)»**.
   Cada acta lleva un código de verificación: si un archivo fue alterado, aparece como «no verificada» y no se suma.

## Seguridad: lo que hace y lo que no

- Impide que un alumno vote dos veces, vea resultados o entre al panel sin el PIN.
- Detecta si el conteo fue modificado fuera del sistema y si un acta fue alterada.
- **No reemplaza la vigilancia del comité:** una persona con conocimientos técnicos y acceso a la PC podría alterar los datos
  del navegador. Por eso el acta oficial es la impresa y firmada por el comité.

## Si algo sale mal

- **Se borraron los datos del navegador:** en la portada elige «Restaurar un respaldo».
- **El panel dice que los datos están dañados:** restaura el último respaldo; si no hay, «Empezar la mesa en blanco».
- **Actualizar desde la versión anterior (`elecciones.html`):** al abrir el sistema nuevo, los votos y el historial
  anteriores se conservan; solo hay que revisar los datos y crear el PIN y la clave de mesa.

## Para desarrolladores

Desde la carpeta raíz del sitio:

```bash
npm install          # herramientas (solo para desarrollar)
npm run build        # copia las librerías a vendor/ y genera css/tailwind.css
npm test             # 21 pruebas automáticas en Microsoft Edge
npm run serve        # sitio en http://localhost:8080
```

Archivos principales: `js/nucleo.js` (datos y reglas), `js/acta.js` (PDF), `js/asistente.js` (instalación),
`js/urna.js` (votación), `js/panel.js` (comité), `js/app.js` (navegación).
