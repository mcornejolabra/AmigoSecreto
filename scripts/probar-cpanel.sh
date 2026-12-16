#!/usr/bin/env bash
# Ejecutar solo con el paquete recién extraído en el entorno temporal de CI.
set -euo pipefail
directorio="${1:?Falta el directorio temporal}"
raiz="$directorio/public_html/amigo-secreto"
test -f "$raiz/index.php"
test ! -e "$raiz/index.html"
test ! -e "$raiz/amigo-secreto.config.php"
test ! -e "$directorio/amigo-secreto.config.php"
export AMIGO_TEST_KEY="$(openssl rand -hex 24)"
export AMIGO_TEST_URL='http://127.0.0.1:8184/index.php'
cat > "$directorio/amigo-secreto.config.php" <<'PHP'
<?php
return [
    'host' => '127.0.0.1', 'database' => 'sorteos_ci', 'username' => 'pruebas_ci',
    'password' => 'pruebas_locales', 'publish_key' => getenv('AMIGO_TEST_KEY'),
];
PHP
php -S 127.0.0.1:8184 -t "$raiz" > "$directorio/servidor.log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
curl --retry 5 --retry-connrefused -fsS "$AMIGO_TEST_URL" -o "$directorio/pagina.html"
grep -q 'data-server="php"' "$directorio/pagina.html"
node tests/php-mysql.mjs
