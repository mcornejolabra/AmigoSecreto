<?php
declare(strict_types=1);

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
header('Referrer-Policy: no-referrer');

// La misma plantilla se puede seguir abriendo directamente sin PHP.
$page = file_get_contents(__DIR__ . '/amigo-secreto.html');
echo str_replace('<html lang="es">', '<html lang="es" data-server="php">', $page);
