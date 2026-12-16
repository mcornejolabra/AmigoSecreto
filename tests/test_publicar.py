import ftplib
from io import BytesIO
import unittest
from unittest.mock import Mock, patch
from zipfile import ZipFile

from scripts import publicar


class DeploymentTests(unittest.TestCase):
    def test_configuracion_privada_fuera_del_sitio(self):
        with ZipFile(BytesIO(), 'w') as package:
            package.writestr('amigo-secreto.config.example.php', '')
            for file in ('index.php', 'api.php', 'php/sorteos.php', 'amigo-secreto.html', 'js/app.js', 'css/styles.css'):
                package.writestr(publicar.PREFIX + file, '')
            self.assertEqual(len(publicar.public_files(package)), 6)
            package.writestr(publicar.PREFIX + 'amigo-secreto.config.php', '')
            with self.assertRaises(ValueError):
                publicar.public_files(package)

    @patch.object(publicar, 'https', return_value=(200, b'otro dominio'))
    def test_directorio_incorrecto_no_reemplaza_archivos(self, _):
        ftp = Mock()
        with self.assertRaises(RuntimeError):
            publicar.upload(ftp, {'index.php': b'portada'})
        ftp.rename.assert_not_called()
        ftp.storbinary.assert_called_once()
        ftp.delete.assert_called_once()

    @patch.object(publicar, 'check_directory')
    def test_transferencia_interrumpida_no_activa_archivos(self, _):
        ftp = Mock()
        ftp.storbinary.side_effect = [None, ftplib.error_temp('Interrupción')]
        with self.assertRaises(ftplib.error_temp):
            publicar.upload(ftp, {'js/app.js': b'a', 'index.php': b'b'})
        ftp.rename.assert_not_called()
        self.assertEqual(ftp.delete.call_count, 2)

    @patch.object(publicar, 'check_directory')
    def test_portada_al_final_y_sin_borrado_general(self, _):
        ftp = Mock()
        publicar.upload(ftp, {'index.php': b'a', 'api.php': b'b', 'js/app.js': b'c'})
        self.assertEqual([call.args[1] for call in ftp.rename.call_args_list], ['js/app.js', 'api.php', 'index.php'])
        ftp.delete.assert_not_called()
