<?php
declare(strict_types=1);

ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
require_once __DIR__ . '/php/sorteos.php';

function respond(int $status, array $data): never
{
    http_response_code($status);
    echo json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    exit;
}

function requestData(): object
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        header('Allow: POST');
        respond(405, ['error' => 'Se requiere una solicitud POST.']);
    }
    $type = explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0];
    if (strtolower(trim($type)) !== 'application/json') {
        respond(415, ['error' => 'Se requiere contenido JSON.']);
    }
    $body = file_get_contents('php://input', false, null, 0, 2000001);
    if (strlen($body) > 2000000) {
        respond(413, ['error' => 'Datos demasiado grandes.']);
    }
    $data = json_decode($body, false, 16);
    if (!is_object($data)) {
        respond(400, ['error' => 'Solicitud inválida.']);
    }
    return $data;
}

try {
    $action = $_GET['action'] ?? '';
    $data = requestData();
    if (!in_array($action, ['create', 'preview', 'open', 'status', 'revoke'], true)) {
        unavailable();
    }
    $config = readConfig();
    if ($action === 'create') {
        if (!is_string($data->key ?? null) || !hash_equals($config['publish_key'], $data->key)) {
            respond(403, ['error' => 'Clave de publicación incorrecta.']);
        }
        validateItems($data->items ?? null);
    }
    $db = connectDatabase($config);
    $result = match ($action) {
        'create' => publishDraw($db, $data->items),
        'status', 'revoke' => manageDraw($db, $action, tokenHash($data->owner ?? null)),
        'preview', 'open' => invitation($db, $action, tokenHash($data->token ?? null)),
    };
    respond($action === 'create' ? 201 : 200, $result);
} catch (Throwable $error) {
    if (isset($db) && $db->inTransaction()) {
        $db->rollBack();
    }
    if ($error instanceof PDOException) {
        if ($error->getCode() === '42S02' && $action !== 'create') {
            respond(404, ['error' => 'El enlace no existe, venció o fue revocado.']);
        }
        error_log('Amigo Secreto: error de MySQL ' . $error->getCode());
        respond(503, ['error' => 'No se pudo acceder a MySQL. Revisa la configuración y los permisos de la base de datos.']);
    }
    if (get_class($error) === RuntimeException::class && in_array($error->getCode(), [400, 404, 503], true)) {
        respond($error->getCode(), ['error' => $error->getMessage()]);
    }
    error_log('Amigo Secreto: ' . get_class($error) . ' en la línea ' . $error->getLine());
    respond(500, ['error' => 'No se pudo completar la operación.']);
}
