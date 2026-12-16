# Amigo Secreto en cPanel

El ZIP instala la aplicación en `public_html/amigo-secreto/`. **Extráelo en el directorio principal de la cuenta, un nivel por encima de `public_html`.** El archivo de configuración privado debe quedar al lado de esa carpeta.

## 1. Preparar el dominio y MySQL

- En [MultiPHP Manager](https://docs.cpanel.net/cpanel/software/multiphp-manager-for-cpanel/), selecciona PHP 8.4 para el dominio. Comprueba que estén habilitados HTTPS y la extensión de PHP `pdo_mysql`.
- En el [asistente de bases de datos](https://docs.cpanel.net/cpanel/databases/mysql-database-wizard/), crea una base MySQL y un usuario exclusivo para la aplicación. Asigna al usuario los permisos `CREATE`, `SELECT`, `INSERT`, `UPDATE` y `DELETE` sobre esa base.
- Anota los nombres completos, incluido el prefijo de la cuenta si aparece. La tabla `amigo_invitaciones` se crea automáticamente al publicar el primer sorteo. Después puedes retirar el permiso `CREATE`.

## 2. Instalar los archivos

1. En el [Administrador de archivos](https://docs.cpanel.net/cpanel/files/file-manager/) abre el directorio principal de la cuenta, normalmente `/home/usuario/`. Si ya hay una instalación en `public_html/amigo-secreto/`, respáldala antes de actualizar.
2. Sube `AmigoSecreto-cPanel-PHP84-MySQL.zip` y utiliza **Extraer** en ese mismo directorio.
3. Copia `amigo-secreto.config.example.php` como `amigo-secreto.config.php`. Si ya tienes una configuración, consérvala.
4. En la copia, completa `database`, `username`, `password` y `publish_key` entre las comillas simples. La clave de publicación es una contraseña independiente que elige el organizador. Utiliza una clave larga y aleatoria. Si tu proveedor indica otro host o puerto, cambia `host` y `port`.
5. Guarda el archivo. Si una contraseña tiene una comilla simple o una barra invertida, escríbela como `\'` o `\\` respectivamente. Mantén las credenciales y los respaldos fuera de `public_html`.

La estructura final para el dominio principal debe quedar así.

```text
/home/usuario/
├── amigo-secreto.config.php
└── public_html/
    └── amigo-secreto/
        ├── index.php
        ├── api.php
        ├── amigo-secreto.html
        ├── php/
        ├── assets/
        ├── css/
        └── js/
```

Si la raíz del dominio es otra, mueve la carpeta pública `amigo-secreto` a esa raíz. PHP busca la configuración en el directorio superior a la raíz del dominio. Puedes definir la variable de entorno `AMIGO_CONFIG` con la ruta absoluta del archivo privado si necesitas otra ubicación.

## 3. Verificar con tres nombres de prueba

Abre `https://tudominio.cl/amigo-secreto/index.php` mediante HTTPS. Usa la dirección definitiva antes de crear invitaciones.

1. Agrega tres participantes de prueba. Avanza al paso **Sorteo** y marca **Activar enlaces privados para este sorteo**. Introduce `publish_key` y pulsa **Sortear**.
2. Copia una invitación y ábrela en una ventana privada. El saludo no marca la apertura. Pulsa **Abrir mi papelito**.
3. En el navegador original pulsa **Actualizar aperturas**. El estado de esa persona debe ser **Visto**.
4. Elimina el sorteo de prueba desde **Mis sorteos** para revocar los enlaces.

Si la opción del servidor no aparece, comprueba que estés en `index.php`. La página `amigo-secreto.html` conserva el modo estático para las invitaciones anteriores. Si ya existía un `index.html` de la versión estática dentro de `amigo-secreto/`, abre la ruta explícita `index.php` o cambia el nombre de ese archivo antiguo tras respaldarlo.

## Datos y vigencia

- Con la opción del servidor activa, PHP guarda los nombres, los resultados, la información del intercambio y los deseos en MySQL. El enlace solo lleva un identificador aleatorio. Cualquier persona que lo tenga puede abrir el resultado.
- Los enlaces vencen a los 90 días. Los registros vencidos se eliminan al publicar el siguiente sorteo. Editar, repetir o eliminar un sorteo en su instalación original revoca sus invitaciones.
- **Mis sorteos** sigue en el navegador del organizador. Exporta un respaldo JSON para cambiar de equipo y haz copias de la base MySQL para conservar los datos publicados. Abrir el mismo dominio en otro equipo no recupera automáticamente el panel.
- Los enlaces estáticos ya enviados siguen siendo autónomos. Los sorteos publicados con el antiguo servidor Node y SQLite necesitan su servidor original. El ZIP no migra esa base de datos.
