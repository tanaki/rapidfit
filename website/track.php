<?php
// Compteur anonyme RapidFit (ni IP, ni cookie, ni user-agent complet stocké).
// POST → une ligne CSV dans stats/events.csv. GET → tableau de bord (?days=7|30|90|0, ?format=json).
date_default_timezone_set('Europe/Paris');

$dir  = __DIR__ . '/stats';
$file = "$dir/events.csv";
// Ordre des colonnes du CSV ; les anciennes lignes, plus courtes, sont complétées par des vides.
const COLS = ['date', 'event', 'version', 'from', 'os', 'origin', 'medium', 'campaign', 'lang', 'tz', 'device', 'platform', 'browser'];

// Catégories grossières déduites du user-agent, qui n'est pas conservé.
function uaInfo(string $ua): array {
    $device = preg_match('/iPad|Tablet/i', $ua) ? 'tablette' : (preg_match('/Mobi|iPhone|Android/i', $ua) ? 'mobile' : 'ordinateur');
    $platform = match (true) {
        (bool) preg_match('/iPhone|iPad|iPod/', $ua)      => 'iOS',
        (bool) preg_match('/Android/', $ua)               => 'Android',
        (bool) preg_match('/Windows/', $ua)               => 'Windows',
        (bool) preg_match('/Macintosh|Mac OS X/', $ua)    => 'macOS',
        (bool) preg_match('/Linux|CrOS/', $ua)            => 'Linux',
        default                                           => 'autre',
    };
    $browser = match (true) {
        (bool) preg_match('/Instagram/', $ua)             => 'Instagram (in-app)',
        (bool) preg_match('/FBAN|FBAV|FB_IAB/', $ua)      => 'Facebook (in-app)',
        (bool) preg_match('/Edg\//', $ua)                 => 'Edge',
        (bool) preg_match('/OPR\//', $ua)                 => 'Opera',
        (bool) preg_match('/Firefox|FxiOS/', $ua)         => 'Firefox',
        (bool) preg_match('/CriOS|Chrome/', $ua)          => 'Chrome',
        (bool) preg_match('/Safari/', $ua)                => 'Safari',
        default                                           => 'autre',
    };
    return [$device, $platform, $browser];
}

// Lecture des stats réservée : empreinte de mot de passe (password_hash), session après connexion.
require __DIR__ . '/config.php'; // définit PASSWORD_HASH ; hors git (dépôt public)
session_set_cookie_params(['lifetime' => 30 * 86400, 'secure' => true, 'httponly' => true, 'samesite' => 'Strict']);

if (isset($_POST['logout'])) {
    session_start();
    $_SESSION = [];
    session_destroy();
    setcookie(session_name(), '', ['expires' => 1, 'path' => '/', 'secure' => true, 'httponly' => true, 'samesite' => 'Strict']);
    header('Location: ' . strtok($_SERVER['REQUEST_URI'], '?#'), true, 303);
    exit;
}

if (isset($_POST['pw'])) {
    session_start();
    if (password_verify($_POST['pw'], PASSWORD_HASH)) {
        session_regenerate_id(true);
        $_SESSION['stats'] = true;
    } else {
        sleep(1); // freine les essais en série
        $_SESSION['stats_error'] = true;
    }
    header('Location: ' . strtok($_SERVER['REQUEST_URI'], '#'), true, 303);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    header('Content-Type: application/json');
    header('Access-Control-Allow-Origin: *');
    $clean = fn($k) => substr(preg_replace('#[^A-Za-z0-9._/+-]#', '', $_POST[$k] ?? ''), 0, 64);
    $event = $clean('event');
    if (!in_array($event, ['visit', 'download', 'install', 'update'], true)) {
        http_response_code(400);
        exit('{"error":"bad event"}');
    }
    $fromApp = in_array($event, ['install', 'update'], true);
    [$device, $platform, $browser] = $fromApp ? ['app', '', ''] : uaInfo($_SERVER['HTTP_USER_AGENT'] ?? '');
    $row = [gmdate('c'), $event, $clean('version'), $clean('from'), $clean('os'),
            $clean('origin') ?: ($fromApp ? 'app' : 'direct'), $clean('medium'), $clean('campaign'),
            $clean('lang'), $clean('tz'), $device, $platform, $browser];
    if (!is_dir($dir)) mkdir($dir, 0755);
    if (!is_file("$dir/.htaccess")) file_put_contents("$dir/.htaccess", "Require all denied\nDeny from all\n");
    file_put_contents($file, implode(',', $row) . "\n", FILE_APPEND | LOCK_EX);
    exit('{"ok":true}');
}

// ── Lecture ──────────────────────────────────────────────────────────────────
session_start();
if (empty($_SESSION['stats'])) {
    $error = !empty($_SESSION['stats_error']);
    unset($_SESSION['stats_error']);
    http_response_code(401);
    ?>
<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex">
<title>RapidFit — Statistiques</title>
<link rel="icon" type="image/svg+xml" href="favicon.svg">
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #08080f; color: #e8e8f0; font: 14px/1.5 -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif; }
  form { background: #0f0f1a; border: 1px solid rgba(255,255,255,0.08); border-radius: 12px; padding: 28px; width: min(320px, 90vw); display: grid; gap: 12px; }
  h1 { margin: 0 0 4px; font-size: 1.1rem; }
  label { color: #7a7a9a; font-size: 0.85rem; }
  input { background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.12); border-radius: 8px; color: inherit; padding: 9px 12px; font: inherit; }
  input:focus { outline: 2px solid #29aaa2; outline-offset: 1px; }
  button { background: #29aaa2; color: #08080f; border: 0; border-radius: 8px; padding: 10px; font: inherit; font-weight: 600; cursor: pointer; }
  .err { color: #ff6b6b; font-size: 0.85rem; margin: 0; }
</style>
</head>
<body>
<form method="post">
  <h1>RapidFit — statistiques</h1>
  <label for="pw">Mot de passe</label>
  <input type="password" id="pw" name="pw" autocomplete="current-password" required autofocus>
  <?php if ($error): ?><p class="err" role="alert">Mot de passe incorrect.</p><?php endif; ?>
  <button type="submit">Se connecter</button>
</form>
</body>
</html>
<?php
    exit;
}
$days  = isset($_GET['days']) ? max(0, (int) $_GET['days']) : 30;
$since = $days ? strtotime("today -" . ($days - 1) . " days") : 0;
$all = [];
foreach (is_file($file) ? file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) : [] as $line) {
    $e = array_combine(COLS, array_slice(array_pad(explode(',', $line), count(COLS), ''), 0, count(COLS)));
    $e['ts'] = strtotime($e['date']);
    if ($e['ts'] >= $since && $e['origin'] !== 'test') $all[] = $e; // ?utm_source=test = mes propres tests
}
$all = array_reverse($all); // plus récents d'abord

if (($_GET['format'] ?? '') === 'json') {
    header('Content-Type: application/json');
    exit(json_encode($all, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
}

$by    = fn(string $event) => array_values(array_filter($all, fn($e) => $e['event'] === $event));
$count = function (array $events, callable|string $key): array {
    $c = [];
    foreach ($events as $e) { $k = (is_string($key) ? $e[$key] : $key($e)) ?: '—'; $c[$k] = ($c[$k] ?? 0) + 1; }
    arsort($c);
    return $c;
};
$visits = $by('visit'); $downloads = $by('download'); $installs = $by('install'); $updates = $by('update');
$conv = fn(int $dl, int $v) => $v ? round(100 * $dl / $v, 1) . ' %' : '—';

// Série journalière (visites / téléchargements)
$firstTs = $since ?: ($all ? min(array_column($all, 'ts')) : time());
$daily = [];
for ($d = strtotime(date('Y-m-d', $firstTs)); $d <= time(); $d = strtotime('+1 day', $d)) $daily[date('Y-m-d', $d)] = ['visit' => 0, 'download' => 0];
foreach ($all as $e) {
    $k = date('Y-m-d', $e['ts']);
    if (isset($daily[$k][$e['event']])) $daily[$k][$e['event']]++;
}
$maxDay = max(1, ...array_map('max', array_values($daily)));

$h = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
$FILE_LABELS = ['mac-arm' => 'macOS Apple Silicon', 'mac-x64' => 'macOS Intel', 'windows' => 'Windows'];

function table(string $title, array $counts, ?array $extra = null, string $extraLabel = ''): string {
    $h = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
    $total = array_sum($counts) ?: 1;
    $out = "<section class=\"card\"><h2>{$h($title)}</h2>";
    if (!$counts) return $out . '<p class="empty">Aucune donnée</p></section>';
    $out .= '<table>';
    foreach (array_slice($counts, 0, 12, true) as $k => $n) {
        $pct = round(100 * $n / $total);
        $x = $extra !== null ? '<td class="num muted" title="' . $h($extraLabel) . '">' . $h($extra[$k] ?? '—') . '</td>' : '';
        $out .= "<tr><td class=\"label\"><span class=\"bar\" style=\"width:{$pct}%\"></span><span>{$h($k)}</span></td><td class=\"num\">{$n}</td><td class=\"num muted\">{$pct} %</td>{$x}</tr>";
    }
    return $out . '</table></section>';
}

// Conversion par origine
$visitsByOrigin = $count($visits, 'origin');
$dlByOrigin     = $count($downloads, 'origin');
$convByOrigin   = [];
foreach ($dlByOrigin as $o => $n) $convByOrigin[$o] = $conv($n, $visitsByOrigin[$o] ?? 0);
?>
<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex">
<title>RapidFit — Statistiques</title>
<link rel="icon" type="image/svg+xml" href="favicon.svg">
<style>
  :root { --teal:#29aaa2; --teal-l:#6ee8e0; --bg:#08080f; --bg2:#0f0f1a; --border:rgba(255,255,255,0.08); --text:#e8e8f0; --muted:#7a7a9a; --visit:#4a4a6a; }
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: var(--bg); color: var(--text); font: 14px/1.5 -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
  .container { max-width: 1100px; margin: 0 auto; padding: 24px; }
  header { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; margin-bottom: 24px; }
  h1 { font-size: 1.3rem; letter-spacing: -0.02em; }
  h1 span { color: var(--muted); font-weight: 400; }
  .periods { display: flex; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; }
  .periods a { color: var(--muted); padding: 6px 14px; text-decoration: none; font-size: 0.85rem; }
  .actions { display: flex; gap: 10px; align-items: center; }
  .logout { background: none; border: 1px solid var(--border); border-radius: 8px; color: var(--muted); padding: 6px 14px; font: inherit; font-size: 0.85rem; cursor: pointer; }
  .logout:hover { color: var(--text); border-color: rgba(255,255,255,0.2); }
  .periods a.active { background: rgba(41,170,162,0.15); color: var(--teal-l); }
  .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; margin-bottom: 12px; }
  .kpi, .card { background: var(--bg2); border: 1px solid var(--border); border-radius: 12px; padding: 16px; }
  .kpi .v { font-size: 1.8rem; font-weight: 700; letter-spacing: -0.03em; }
  .kpi .l { color: var(--muted); font-size: 0.8rem; }
  .kpi.main .v { color: var(--teal-l); }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 12px; margin-bottom: 12px; }
  h2 { font-size: 0.8rem; color: var(--muted); font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 10px; }
  table { width: 100%; border-collapse: collapse; }
  td, th { padding: 5px 0; vertical-align: middle; }
  th { text-align: left; color: var(--muted); font-weight: 500; font-size: 0.78rem; border-bottom: 1px solid var(--border); padding-right: 12px; }
  .label { position: relative; width: 100%; padding-left: 8px; }
  .label .bar { position: absolute; left: 0; top: 3px; bottom: 3px; background: rgba(41,170,162,0.14); border-radius: 4px; }
  .label span:last-child { position: relative; }
  .num { text-align: right; padding-left: 14px; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .muted { color: var(--muted); }
  .empty { color: var(--muted); font-size: 0.85rem; }
  .chart { display: flex; align-items: flex-end; gap: 2px; height: 160px; margin-top: 12px; }
  .day { flex: 1; display: flex; align-items: flex-end; gap: 1px; height: 100%; }
  .day i { flex: 1; border-radius: 2px 2px 0 0; }
  .day i.v { background: var(--visit); } .day i.d { background: var(--teal); }
  .day:hover i { filter: brightness(1.4); }
  .axis { display: flex; justify-content: space-between; color: var(--muted); font-size: 0.75rem; margin-top: 6px; }
  .legend { display: flex; gap: 16px; font-size: 0.8rem; color: var(--muted); }
  .legend b { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 6px; vertical-align: -1px; }
  .recent { overflow-x: auto; }
  .recent td { border-bottom: 1px solid var(--border); padding: 6px 12px 6px 0; white-space: nowrap; }
  .tag { display: inline-block; padding: 1px 8px; border-radius: 10px; font-size: 0.75rem; background: rgba(255,255,255,0.06); color: var(--muted); }
  .tag.download { background: rgba(41,170,162,0.18); color: var(--teal-l); }
  .tag.install { background: rgba(77,171,247,0.18); color: #4dabf7; }
  .tag.update { background: rgba(255,221,0,0.14); color: #f0d000; }
</style>
</head>
<body>
<div class="container">
  <header>
    <h1>RapidFit <span>— statistiques</span></h1>
    <div class="actions">
    <nav class="periods">
      <?php foreach ([7 => '7 j', 30 => '30 j', 90 => '90 j', 0 => 'Tout'] as $d => $l): ?>
        <a href="?days=<?= $d ?>" class="<?= $d === $days ? 'active' : '' ?>"><?= $l ?></a>
      <?php endforeach; ?>
    </nav>
    <form method="post"><button class="logout" name="logout" value="1">Se déconnecter</button></form>
    </div>
  </header>

  <div class="kpis">
    <div class="kpi"><div class="v"><?= count($visits) ?></div><div class="l">Visites de la page</div></div>
    <div class="kpi main"><div class="v"><?= count($downloads) ?></div><div class="l">Téléchargements</div></div>
    <div class="kpi"><div class="v"><?= $conv(count($downloads), count($visits)) ?></div><div class="l">Conversion visite → téléchargement</div></div>
    <div class="kpi"><div class="v"><?= count($installs) ?></div><div class="l">Premiers lancements (app)</div></div>
    <div class="kpi"><div class="v"><?= count($updates) ?></div><div class="l">Mises à jour installées</div></div>
  </div>

  <section class="card" style="margin-bottom:12px">
    <header style="margin:0">
      <h2 style="margin:0">Par jour</h2>
      <div class="legend"><span><b style="background:var(--visit)"></b>Visites</span><span><b style="background:var(--teal)"></b>Téléchargements</span></div>
    </header>
    <div class="chart">
      <?php foreach ($daily as $day => $c): ?>
        <div class="day" title="<?= $h(date('d/m', strtotime($day))) ?> — <?= $c['visit'] ?> visite(s), <?= $c['download'] ?> téléchargement(s)">
          <i class="v" style="height:<?= round(100 * $c['visit'] / $maxDay, 1) ?>%"></i>
          <i class="d" style="height:<?= round(100 * $c['download'] / $maxDay, 1) ?>%"></i>
        </div>
      <?php endforeach; ?>
    </div>
    <div class="axis"><span><?= $h(date('d/m/Y', strtotime(array_key_first($daily)))) ?></span><span><?= date('d/m/Y') ?></span></div>
  </section>

  <div class="grid">
    <?= table('Origine des téléchargements', $dlByOrigin, $convByOrigin, 'Conversion depuis cette origine') ?>
    <?= table('Origine des visites', $visitsByOrigin) ?>
    <?= table('Fichier téléchargé', $count($downloads, fn($e) => $FILE_LABELS[$e['os']] ?? $e['os'])) ?>
    <?= table('Appareil du visiteur (téléchargements)', $count($downloads, fn($e) => trim("{$e['platform']} · {$e['device']}", ' ·'))) ?>
    <?= table('Navigateur (téléchargements)', $count($downloads, 'browser')) ?>
    <?= table('Campagnes (utm_campaign · utm_medium)', $count(array_filter($downloads, fn($e) => $e['campaign'] || $e['medium']), fn($e) => trim("{$e['campaign']} · {$e['medium']}", ' ·'))) ?>
    <?= table('Fuseau horaire (téléchargements)', $count($downloads, 'tz')) ?>
    <?= table('Langue (téléchargements)', $count($downloads, 'lang')) ?>
    <?= table('Mises à jour (de → vers)', $count($updates, fn($e) => "{$e['from']} → {$e['version']}")) ?>
    <?= table('Premiers lancements par système', $count($installs, 'os')) ?>
  </div>

  <section class="card recent">
    <h2>Derniers événements</h2>
    <?php if (!$all): ?><p class="empty">Aucune donnée</p><?php else: ?>
    <table>
      <tr><th>Date</th><th>Événement</th><th>Version</th><th>Fichier / système</th><th>Origine</th><th>Appareil</th><th>Navigateur</th><th>Langue</th><th>Fuseau</th></tr>
      <?php foreach (array_slice($all, 0, 100) as $e): ?>
      <tr>
        <td class="muted"><?= date('d/m/Y H:i', $e['ts']) ?></td>
        <td><span class="tag <?= $h($e['event']) ?>"><?= $h($e['event']) ?></span></td>
        <td><?= $h($e['from'] ? "{$e['from']} → {$e['version']}" : $e['version']) ?></td>
        <td><?= $h($FILE_LABELS[$e['os']] ?? $e['os']) ?></td>
        <td><?= $h(trim("{$e['origin']} {$e['campaign']}")) ?></td>
        <td><?= $h(trim("{$e['platform']} {$e['device']}")) ?></td>
        <td><?= $h($e['browser']) ?></td>
        <td><?= $h($e['lang']) ?></td>
        <td class="muted"><?= $h($e['tz']) ?></td>
      </tr>
      <?php endforeach; ?>
    </table>
    <?php endif; ?>
  </section>
</div>
</body>
</html>
