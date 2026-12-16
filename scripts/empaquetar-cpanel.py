"""Construye el paquete de cPanel desde una lista de archivos públicos."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parent.parent
path = root / "dist" / "AmigoSecreto-cPanel-PHP84-MySQL.zip"
path.parent.mkdir(exist_ok=True)
public = ["index.php", "api.php", "php/sorteos.php", "amigo-secreto.html"]
for folder, patterns in {
    "js": ["*.js"],
    "js/vendor": ["*.js", "*-LICENSE.txt"],
    "css": ["*.css"],
    "assets/fonts": ["*.woff2", "*-LICENSE.txt"],
    "assets/images": ["*.svg"],
}.items():
    for pattern in patterns:
        public.extend(str(f.relative_to(root)) for f in sorted((root / folder).glob(pattern)))

with ZipFile(path, "w", compression=ZIP_DEFLATED) as archive:
    archive.write(root / "amigo-secreto.config.example.php", "amigo-secreto.config.example.php")
    archive.write(root / "CPANEL.md", "INSTALAR-AmigoSecreto.md")
    for file in public:
        archive.write(root / file, "public_html/amigo-secreto/" + file)
print(path)
