# Amigo Secreto en cPanel

## Despliegue continuo en amigo-secreto.devplus.cl

El flujo [Amigo Secreto - cPanel](https://github.com/mcornejolabra/AmigoSecreto/actions/workflows/cpanel.yml) publica el contenido de la aplicación en la raíz del subdominio después de validar cada cambio de `main`. Para esta modalidad no hace falta extraer el ZIP en el hosting.

### Preparación única

1. En [Dominios de cPanel](https://docs.cpanel.net/cpanel/domains/domains/) crea `amigo-secreto.devplus.cl` con su propia carpeta, por ejemplo `/home/USUARIO/amigo-secreto.devplus.cl/`. Deja desmarcada la opción de compartir la raíz del dominio principal. Comprueba que el DNS apunte al hosting y que HTTPS tenga un certificado válido. Si administras el DNS fuera de cPanel, crea allí el registro indicado por tu proveedor.
2. Configura PHP y MySQL según el apartado 1 de esta guía. Copia [la plantilla de configuración](./amigo-secreto.config.example.php) a `/home/USUARIO/amigo-secreto.config.php`, completa los cuatro campos y mantenla fuera de todas las carpetas públicas. Si la raíz del subdominio se encuentra dentro de `public_html/`, la aplicación también busca el archivo en el directorio superior a `public_html/`.
3. Crea una [cuenta FTP dedicada](https://docs.cpanel.net/cpanel/files/ftp-accounts/) cuya carpeta inicial sea exactamente la raíz del subdominio. El servidor debe admitir FTPS explícito con un certificado válido y el cambio de nombre de archivos. Evita la cuenta principal de cPanel.
4. En [GitHub → Settings → Environments → production](https://github.com/mcornejolabra/AmigoSecreto/settings/environments) crea los siguientes **Environment secrets**. Las credenciales de MySQL y la clave de publicación permanecen en el servidor.

| Secreto | Valor |
| --- | --- |
| `FTPS_HOST` | Nombre de servidor FTP indicado por el hosting, sin protocolo, puerto ni ruta. Debe coincidir con su certificado TLS. |
| `FTPS_USER` | Usuario completo de la cuenta FTP dedicada |
| `FTPS_PASSWORD` | Contraseña de esa cuenta |

El puerto predeterminado es 21. Para otro puerto de FTPS explícito, crea la variable de entorno `FTPS_PORT` en GitHub. Mantén el entorno limitado a la rama `main`.

### Primera publicación y actualizaciones

Usa **Run workflow** en [GitHub Actions](https://github.com/mcornejolabra/AmigoSecreto/actions/workflows/cpanel.yml) con la rama `main` cuando termines la preparación. Si falta el DNS, el paso de publicación se omite y debes ejecutar el flujo de nuevo una vez que resuelva.

En adelante, abre un pull request hacia `main`. La validación ejecuta pruebas de JavaScript, PHP 8.4, MySQL 8.4 y del publicador sin credenciales del hosting. Al fusionarse el cambio se repiten las pruebas y se publica la revisión vigente de `main`. Los cambios de la base de datos y la gestión de sorteos son independientes de la subida de archivos.

Antes de sustituir archivos, el publicador verifica un marcador temporal por HTTPS. Luego transfiere los archivos con nombres temporales y los renombra uno a uno, con `index.php` al final. Conserva los archivos ajenos al paquete. Un fallo durante los renombrados podría dejar versiones mezcladas. Si ocurre, vuelve a ejecutar el flujo sobre la última revisión. Para revertir código crea un pull request de reversión. La comprobación final verifica la portada y la API sin crear sorteos reales.

Si falla la comprobación de portada, revisa que no haya un `index.html` antiguo que tenga prioridad sobre `index.php`. Para comprobar el flujo de invitaciones del apartado 3, usa `https://amigo-secreto.devplus.cl/index.php`.

## Instalación manual con ZIP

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

Si la raíz del dominio es otra, mueve la carpeta pública `amigo-secreto` a esa raíz. PHP busca la configuración fuera de `public_html` o, si la ruta no incluye esa carpeta, en el directorio superior a la raíz del dominio. Puedes definir la variable de entorno `AMIGO_CONFIG` con la ruta absoluta del archivo privado si necesitas otra ubicación.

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
