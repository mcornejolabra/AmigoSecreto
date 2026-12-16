<?php
declare(strict_types=1);

const LIFETIME_SECONDS = 90 * 86400;

function readConfig(): array
{
    // Algunos proveedores crean el subdominio dentro del sitio principal.
    $documentRoot = $_SERVER['DOCUMENT_ROOT'];
    $privateDir = preg_match('~^(.+)/public_html(?:/|$)~', $documentRoot, $match)
        ? $match[1] : dirname($documentRoot);
    $file = getenv('AMIGO_CONFIG') ?: $privateDir . '/amigo-secreto.config.php';
    $config = is_readable($file) ? require $file : null;
    foreach (['host', 'database', 'username', 'password', 'publish_key'] as $name) {
        if (!is_string($config[$name] ?? null) || trim($config[$name]) === '') {
            throw new RuntimeException('Falta completar la configuración privada del servidor.', 503);
        }
    }
    return $config;
}

function connectDatabase(array $config): PDO
{
    if (!extension_loaded('pdo_mysql')) {
        throw new RuntimeException('El servidor necesita la extensión pdo_mysql de PHP.', 503);
    }
    $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
        $config['host'], $config['port'] ?? 3306, $config['database']);
    return new PDO($dsn, $config['username'], $config['password'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_EMULATE_PREPARES => false,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
}

function prepareTable(PDO $db): void
{
    // Las instalaciones existentes solo necesitan permisos de lectura y escritura.
    try {
        $db->exec('DELETE FROM amigo_invitaciones WHERE expires_at <= UNIX_TIMESTAMP()');
    } catch (PDOException $error) {
        if ($error->getCode() !== '42S02') {
            throw $error;
        }
        $db->exec(<<<'SQL'
            CREATE TABLE IF NOT EXISTS amigo_invitaciones (
                token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
                owner_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
                sort_order SMALLINT UNSIGNED NOT NULL,
                payload TEXT NOT NULL,
                expires_at BIGINT UNSIGNED NOT NULL,
                opened_at BIGINT UNSIGNED DEFAULT NULL,
                UNIQUE KEY owner_order (owner_hash, sort_order),
                KEY expiry (expires_at)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
            SQL);
    }
}

function validateItems(mixed $items): void
{
    $error = new RuntimeException('Datos del sorteo inválidos.', 400);
    if (!is_array($items) || !array_is_list($items) || count($items) < 3 || count($items) > 500) {
        throw $error;
    }
    $givers = $recipients = [];
    foreach ($items as $item) {
        if (!is_object($item)) {
            throw $error;
        }
        foreach (['g', 'r', 'e', 'b', 'd', 'w'] as $field) {
            if (!is_string($item->$field ?? null) || !preg_match('/\A.{0,400}\z/us', $item->$field)) {
                throw $error;
            }
        }
        if (trim($item->g) === '' || $item->g === $item->r) {
            throw $error;
        }
        $givers[] = $item->g;
        $recipients[] = $item->r;
    }
    sort($givers, SORT_STRING);
    sort($recipients, SORT_STRING);
    if ($givers !== $recipients || count(array_unique($givers)) !== count($items)) {
        throw $error;
    }
}

function publishDraw(PDO $db, array $items): array
{
    prepareTable($db);
    $owner = bin2hex(random_bytes(24));
    $ownerHash = hash('sha256', $owner);
    $expires = time() + LIFETIME_SECONDS;
    $tokens = [];
    $insert = $db->prepare('INSERT INTO amigo_invitaciones
        (token_hash, owner_hash, sort_order, payload, expires_at) VALUES (?, ?, ?, ?, ?)');
    $db->beginTransaction();
    foreach ($items as $index => $item) {
        $token = bin2hex(random_bytes(24));
        $tokens[] = $token;
        $payload = array_intersect_key((array) $item, array_flip(['g', 'r', 'e', 'b', 'd', 'w']));
        $insert->execute([hash('sha256', $token), $ownerHash, $index,
            json_encode($payload, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE), $expires]);
    }
    $db->commit();
    return ['owner' => $owner, 'tokens' => $tokens, 'expires' => $expires * 1000];
}

function unavailable(): never
{
    throw new RuntimeException('El enlace no existe, venció o fue revocado.', 404);
}

function tokenHash(mixed $token): string
{
    if (!is_string($token) || !preg_match('/\A[a-f0-9]{48}\z/', $token)) {
        unavailable();
    }
    return hash('sha256', $token);
}

function manageDraw(PDO $db, string $action, string $ownerHash): array
{
    if ($action === 'revoke') {
        $delete = $db->prepare('DELETE FROM amigo_invitaciones WHERE owner_hash = ?');
        $delete->execute([$ownerHash]);
        return ['revoked' => true];
    }
    $query = $db->prepare('SELECT opened_at IS NOT NULL FROM amigo_invitaciones
        WHERE owner_hash = ? AND expires_at > UNIX_TIMESTAMP() ORDER BY sort_order');
    $query->execute([$ownerHash]);
    $rows = $query->fetchAll(PDO::FETCH_COLUMN);
    if (!$rows) {
        unavailable();
    }
    return ['viewed' => array_map('boolval', $rows)];
}

function invitation(PDO $db, string $action, string $hash): array
{
    $opening = $action === 'open';
    if ($opening) {
        $db->beginTransaction();
    }
    $query = $db->prepare('SELECT payload FROM amigo_invitaciones
        WHERE token_hash = ? AND expires_at > UNIX_TIMESTAMP()' . ($opening ? ' FOR UPDATE' : ''));
    $query->execute([$hash]);
    $row = $query->fetchColumn();
    if ($row === false) {
        unavailable();
    }
    $item = json_decode($row, true, 16, JSON_THROW_ON_ERROR);
    if (!$opening) {
        return ['g' => $item['g'], 'e' => $item['e'], 'b' => $item['b'], 'd' => $item['d']];
    }
    $mark = $db->prepare('UPDATE amigo_invitaciones SET opened_at = UNIX_TIMESTAMP()
        WHERE token_hash = ? AND opened_at IS NULL');
    $mark->execute([$hash]);
    $db->commit();
    return ['r' => $item['r'], 'w' => $item['w']];
}
