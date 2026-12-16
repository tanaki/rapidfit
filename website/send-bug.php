<?php
header('Content-Type: application/json');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

$name    = trim($_POST['name']    ?? '');
$email   = trim($_POST['email']   ?? '');
$message = trim($_POST['message'] ?? '');
$version = trim($_POST['version'] ?? '');

if (empty($message)) {
    http_response_code(400);
    echo json_encode(['error' => 'Message requis']);
    exit;
}

$name    = htmlspecialchars($name,    ENT_QUOTES, 'UTF-8');
$email   = filter_var($email, FILTER_VALIDATE_EMAIL) ? $email : '';
$message = htmlspecialchars($message, ENT_QUOTES, 'UTF-8');
$version = htmlspecialchars($version, ENT_QUOTES, 'UTF-8');

$to      = 'escampette.bike+rapidfit@gmail.com';
$subject = 'RapidFit - Bug report' . ($version ? " (v$version)" : '');

$body  = "Bug report RapidFit\n\n";
if ($name)    $body .= "Nom     : $name\n";
if ($email)   $body .= "Email   : $email\n";
if ($version) $body .= "Version : $version\n";
$body .= "\nDescription :\n$message\n";

$headers  = "From: noreply@escampette.bike\r\n";
$headers .= "Reply-To: " . ($email ?: 'noreply@escampette.bike') . "\r\n";

$sent = mail($to, $subject, $body, $headers);

echo json_encode($sent ? ['ok' => true] : ['error' => 'Echec envoi']);
