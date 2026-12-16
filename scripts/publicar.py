"""Entrega el contenido público del ZIP a la raíz de una cuenta FTPS dedicada."""
import ftplib
import http.client
import io
import json
import os
from pathlib import Path, PurePosixPath
import secrets
import ssl
from zipfile import ZipFile

DOMAIN = 'amigo-secreto.devplus.cl'
PREFIX = 'public_html/amigo-secreto/'
PACKAGE = Path(__file__).resolve().parents[1] / 'dist' / 'AmigoSecreto-cPanel-PHP84-MySQL.zip'


class ExplicitTLS(ftplib.FTP_TLS):
    """Reutiliza la sesión TLS de control en la conexión de datos de cPanel."""

    def ntransfercmd(self, cmd, rest=None):
        if not self._prot_p:
            raise RuntimeError('El canal de datos debe usar TLS.')
        conn, size = ftplib.FTP.ntransfercmd(self, cmd, rest)
        try:
            return self.context.wrap_socket(
                conn, server_hostname=self.host, session=self.sock.session
            ), size
        except Exception:
            conn.close()
            raise


def public_files(package):
    result = {}
    for name in package.namelist():
        if not name.startswith(PREFIX) or name.endswith('/'):
            continue
        relative = name[len(PREFIX):]
        path = PurePosixPath(relative)
        if path.is_absolute() or '..' in path.parts or any(c in relative for c in '\r\n\\'):
            raise ValueError('Ruta inválida en el ZIP.')
        if relative not in ('index.php', 'api.php', 'php/sorteos.php', 'amigo-secreto.html'):
            if path.parts[0] not in ('css', 'assets', 'js') or path.suffix not in (
                '.js', '.css', '.svg', '.woff2', '.txt'
            ):
                raise ValueError('Archivo inesperado en la carpeta pública.')
        result[relative] = package.read(name)
    required = {'index.php', 'api.php', 'php/sorteos.php', 'amigo-secreto.html', 'js/app.js', 'css/styles.css'}
    if not required.issubset(result):
        raise ValueError('Paquete incompleto.')
    return result


def https(path, payload=None):
    conn = http.client.HTTPSConnection(DOMAIN, timeout=20, context=ssl.create_default_context())
    try:
        if payload is None:
            conn.request('GET', path)
        else:
            conn.request('POST', path, json.dumps(payload), {'Content-Type': 'application/json'})
        response = conn.getresponse()
        return response.status, response.read(256000)
    finally:
        conn.close()


def check_directory(ftp):
    # El dominio debe servir el archivo recién creado desde la raíz de esta cuenta.
    marker = 'verificar-' + secrets.token_hex(16) + '.txt'
    value = secrets.token_hex(24).encode('ascii')
    ftp.storbinary('STOR ' + marker, io.BytesIO(value))
    try:
        if https('/' + marker) != (200, value):
            raise RuntimeError('La carpeta FTPS no corresponde al subdominio. Se canceló la publicación.')
    finally:
        ftp.delete(marker)


def upload(ftp, files):
    check_directory(ftp)
    for directory in sorted({str(parent) for path in files for parent in PurePosixPath(path).parents} - {'.'}):
        try:
            ftp.mkd(directory)
        except ftplib.error_perm:
            # Verificar que el directorio exista y sea accesible.
            current = ftp.pwd()
            ftp.cwd(directory)
            ftp.cwd(current)

    pending = {}
    release = secrets.token_hex(10)
    try:
        for name, content in files.items():
            path = PurePosixPath(name)
            temp = str(path.with_name('carga-' + release + '-' + path.name))
            pending[name] = temp
            ftp.storbinary('STOR ' + temp, io.BytesIO(content))
        # Finalizar todas las transferencias antes de sustituir archivos, con la portada al final.
        for name in sorted(files, key=lambda item: (item == 'index.php', item == 'api.php', item)):
            ftp.rename(pending[name], name)
            del pending[name]
    finally:
        for temp in pending.values():
            try:
                ftp.delete(temp)
            except ftplib.all_errors:
                pass


def verify_site():
    status, page = https('/?revision=' + secrets.token_hex(8))
    if status != 200 or b'<html lang="es" data-server="php">' not in page:
        raise RuntimeError('La portada no carga index.php. Revisa el índice y la versión PHP del dominio.')
    status, body = https('/api.php?action=preview', {'token': secrets.token_hex(24)})
    if status != 404 or b'El enlace no existe' not in body:
        raise RuntimeError('Comprueba pdo_mysql, la configuración privada y la conexión a MySQL.')


def main():
    missing = [name for name in ('FTPS_HOST', 'FTPS_USER', 'FTPS_PASSWORD') if not os.getenv(name)]
    if missing:
        raise SystemExit('Faltan secretos en production: ' + ', '.join(missing))
    with ZipFile(PACKAGE) as package:
        files = public_files(package)
    try:
        print('Conectando por FTPS explícito.', flush=True)
        with ExplicitTLS(context=ssl.create_default_context(), timeout=35) as ftp:
            ftp.connect(os.environ['FTPS_HOST'], int(os.getenv('FTPS_PORT') or '21'))
            ftp.login(os.environ['FTPS_USER'], os.environ['FTPS_PASSWORD'])
            ftp.prot_p()
            print('Comprobando el directorio y subiendo los archivos públicos.', flush=True)
            upload(ftp, files)
        print('Verificando la portada y la API mediante HTTPS.', flush=True)
        verify_site()
    except (OSError, ftplib.Error, http.client.HTTPException, ValueError) as error:
        raise SystemExit('Fallo en la conexión o transferencia (' + type(error).__name__ +
                         '). Revisa el certificado, la cuenta FTPS y los permisos.') from None
    print('Publicación verificada en https://' + DOMAIN + '/')


if __name__ == '__main__':
    main()
