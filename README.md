# Amigo Secreto

Abre `index.html` o `amigo-secreto.html` en un navegador moderno. La portada conserva la dirección de la página original para que funcionen las invitaciones anteriores. Las fuentes, las ilustraciones y las bibliotecas se cargan desde el proyecto.

## Publicar en cPanel con PHP 8.4 y MySQL

Consulta la [guía de despliegue continuo desde main al subdominio](CPANEL.md) y las instrucciones de instalación manual. El paquete para el dominio principal usa `index.php`, `api.php` y PDO MySQL. Funciona en una subcarpeta, sin Node.js, Composer ni reglas de reescritura. Para regenerar el ZIP desde el repositorio ejecuta `python3 scripts/empaquetar-cpanel.py`. El paquete queda en `dist/` e incluye únicamente una plantilla vacía de configuración.

Para comprobar una instalación de prueba define `AMIGO_TEST_URL` con la URL completa de `index.php` y `AMIGO_TEST_KEY` con su clave de publicación. Ejecuta `node tests/php-mysql.mjs` en el equipo de desarrollo. La prueba crea un sorteo temporal y lo revoca al terminar.

## Organizar el intercambio

1. Escribe el nombre, el presupuesto y la fecha si los conoces. La cuenta regresiva usa la fecha local del dispositivo.
2. Agrega entre 3 y 500 participantes. Puedes separar los nombres con comas o importar un CSV o la primera hoja de un Excel `.xlsx` de hasta 2 MB. La primera columna contiene nombres y la segunda, deseos opcionales. El encabezado es opcional. Por ejemplo,

   ```csv
   Nombre;Deseos
   Ana;Té de hojas
   Diego;Una novela
   Paz;Una planta
   ```

3. Edita los deseos y las exclusiones. Cada exclusión funciona en ambos sentidos. El botón para continuar se habilita cuando existe al menos una combinación válida.
4. Revisa la lista y sortea. Comparte cada enlace o QR solo con la persona correspondiente. Para pasar el teléfono entre participantes, usa **Ver aquí** y oculta el resultado antes de entregarlo.
5. Confirma los envíos después de usar WhatsApp o correo. También puedes cambiar el estado manualmente. Los registros de la versión anterior con estado ambiguo aparecen como **Por verificar**.

En **Mis sorteos** puedes crear, cambiar y eliminar intercambios. **Exportar todos** descarga un respaldo JSON con resultados, deseos y claves de gestión de los sorteos publicados. Guárdalo en privado. **Restaurar** agrega sorteos sin sobrescribir los existentes. El almacenamiento local depende del navegador y de la dirección del sitio. Exporta antes de cambiar de dispositivo o de dominio.

## Compartir desde un sitio estático

Publica los dos archivos HTML junto con las carpetas `assets/`, `css/` y `js/`, conservando sus rutas. Puedes utilizar GitHub Pages. Al abrir un archivo local, escribe la URL pública en **Dirección de los enlaces** para que otras personas puedan consultarlos desde sus teléfonos.

Cada enlace estático contiene los datos del intercambio, un destinatario y sus deseos en forma codificada. Cualquier persona que lo tenga puede leer el resultado. Estos enlaces siguen funcionando si vuelves a sortear. Las aperturas en otros dispositivos no se registran.

## Servidor anterior de Node.js y SQLite

Para crear enlaces revocables y consultar aperturas, ejecuta el servidor desde la raíz del proyecto. Se probó con Node.js 22.15.1 y su módulo integrado `node:sqlite`.

```sh
node server.mjs
```

Abre [la aplicación local](http://127.0.0.1:3000). En **Sorteo**, despliega **Usar enlaces del servidor**, activa la opción e ingresa la clave temporal que muestra la terminal. La clave permite publicar sorteos, así que consérvala para el organizador.

Para compartir fuera de tu equipo, aloja el servidor Node en la raíz de un dominio con HTTPS y almacenamiento persistente. Abre la aplicación desde esa dirección antes de crear el sorteo. Las direcciones locales solo funcionan en el mismo equipo. GitHub Pages sirve la versión estática.

| Variable opcional | Función | Valor predeterminado |
| --- | --- | --- |
| `PUBLISH_KEY` | Clave de publicación del organizador | Aleatoria en cada arranque |
| `HOST` | Dirección de escucha | `127.0.0.1` |
| `PORT` | Puerto | `3000` |
| `DATA_DIR` | Directorio privado para la base SQLite | `~/.amigo-secreto` |

El servidor almacena los datos del intercambio en SQLite. Quien tenga el enlace puede abrir el papelito durante 90 días. El identificador aleatorio del enlace permite consultar un solo resultado. El organizador conserva el reparto en el navegador y puede consultar las aperturas con **Actualizar aperturas**. Abrir la invitación solo muestra el saludo. La apertura se registra cuando se solicita el resultado.

Editar, repetir o eliminar un sorteo en su servidor revoca los enlaces anteriores. Conserva tanto el respaldo JSON como la base SQLite si necesitas recuperar los enlaces publicados. Un respaldo JSON por sí solo no vuelve a activar un enlace revocado.

## Desarrollo

- `js/sorteo.js` comprueba las exclusiones y calcula el reparto mediante emparejamiento bipartito.
- `js/participantes.js` y `js/storage.js` gestionan importaciones, listas, migración y respaldos.
- `js/compartir.js` y `js/resultados.js` preparan los enlaces y las vistas de resultados.
- `js/app.js` e `js/interfaz.js` gestionan la navegación y los controles.
- `css/` separa el diseño general, los componentes y las animaciones.

Ejecuta las pruebas desde la raíz del proyecto.

```sh
node --test tests/*.test.mjs
```

Las copias locales de qrcode-generator 2.0.4 y read-excel-file 5.8.8 están en `js/vendor/`. Las fuentes Fraunces y Nunito Sans se encuentran en `assets/fonts/`. Cada directorio incluye las licencias correspondientes.
