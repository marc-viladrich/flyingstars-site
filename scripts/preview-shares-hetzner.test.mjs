// Hetzner Share-Gateway (__share/<token>/): Apache-Router (previews.htaccess), PHP-Einstieg (share-enter.php),
// Host-Einrichtung (remote-setup.sh) und Ablauf-Aufräumen (tick.sh prune_expired_shares).
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {
  access, chmod, copyFile, cp, mkdtemp, mkdir, readFile, rm, stat, symlink, writeFile,
} from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const kit = path.join(root, 'deploy/hetzner/kit');
const HTTPD = process.env.HTTPD_BIN || '/usr/sbin/httpd';
const APACHE_MODULES = process.env.APACHE_MODULE_DIR || '/usr/libexec/apache2';
const PHP = process.env.PHP_BIN || 'php';

const hasCmd = (cmd) => spawnSync('sh', ['-c', `command -v ${cmd}`], {encoding: 'utf8'}).status === 0;
const exists = (file) => access(file).then(() => true, () => false);
const sha256 = (value) => createHash('sha256').update(value).digest('hex');

const freePort = () => new Promise((resolve, reject) => {
  const server = net.createServer();
  server.listen(0, '127.0.0.1', () => {
    const {port} = server.address();
    server.close(() => resolve(port));
  });
  server.on('error', reject);
});

const request = (port, host, target, headers = {}) => new Promise((resolve, reject) => {
  const req = http.request(
    {host: '127.0.0.1', port, path: target, method: 'GET', headers: {Host: host, ...headers}},
    (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({status: res.statusCode, headers: res.headers, body}));
    },
  );
  req.on('error', reject);
  req.end();
});

const until = async (check, ms = 5000) => {
  const end = Date.now() + ms;
  for (;;) {
    if (await check()) return;
    if (Date.now() > end) throw Error('Zeitüberschreitung');
    await new Promise((r) => setTimeout(r, 50));
  }
};

function renderPreviewsHtaccess(template, {
  hostre = 'preview\\.flyingstars\\.art',
  base = '/',
  target = '',
  dir = '/var/www/_previews',
} = {}) {
  return template
    .replaceAll('@HOSTRE@', hostre)
    .replaceAll('@BASE@', base)
    .replaceAll('@TARGET@', target)
    .replaceAll('@DIR@', dir);
}

test('previews.htaccess: enthält Referrer-Policy, _shares-Sperre, __share vor __branch, fss vor fsb und saubere Platzhalter', async () => {
  const src = await readFile(path.join(kit, 'previews.htaccess'), 'utf8');
  const rendered = renderPreviewsHtaccess(src);
  assert.doesNotMatch(rendered, /@[A-Z]+@/, 'alle Platzhalter ersetzt');
  assert.match(src, /Header always set Referrer-Policy "no-referrer"/);
  assert.match(src, /RewriteRule \^_shares\?\(\?:\/\|\$\) - \[R=404,L\]/);

  const idxBlockShares = src.indexOf('RewriteRule ^_shares?(?:/|$)');
  const idxShare = src.indexOf('RewriteRule ^__share/');
  const idxBranch = src.indexOf('RewriteRule ^__branch/');
  const idxFss = src.indexOf('fss=([a-f0-9]{64})');
  const idxExpiredFallback = src.indexOf('_share/enter.php?expired=1');
  const idxFsb = src.indexOf('fsb=([a-z0-9][a-z0-9-]{0,62})');

  assert.ok(idxBlockShares > 0 && idxShare > idxBlockShares, '_shares-Sperre vor __share');
  assert.ok(idxBranch > idxShare, '__share vor __branch');
  assert.ok(idxFss > idxBranch, 'fss-Auswertung nach __branch');
  assert.ok(idxExpiredFallback > idxFss, 'abgelaufener fss-Rückfall nach fss-Auswertung');
  assert.ok(idxFsb > idxExpiredFallback, 'fss komplett vor fsb');
  assert.match(src, /CO=fss:none:%\{HTTP_HOST\}:-1:@BASE@:false:true/, '__branch löscht fss');
});

async function startPreviewApache(t) {
  try {
    await access(HTTPD);
    await access(path.join(APACHE_MODULES, 'mod_mpm_event.so'));
  } catch {
    t.skip('Lokaler Apache fehlt.');
    return null;
  }

  const folder = await mkdtemp(path.join(os.tmpdir(), 'fs-share-apache-'));
  const previews = path.join(folder, '_previews');
  await mkdir(path.join(previews, '.r', 'demo-1', 'kontakt'), {recursive: true});
  await mkdir(path.join(previews, '.r', 'zwei-1'), {recursive: true});
  await mkdir(path.join(previews, '.meta'), {recursive: true});
  await mkdir(path.join(previews, '_share'), {recursive: true});
  await mkdir(path.join(previews, '_shares', '.meta'), {recursive: true});
  await mkdir(path.join(previews, '_hook'), {recursive: true});
  await mkdir(path.join(previews, '.well-known', 'acme-challenge'), {recursive: true});

  const router = renderPreviewsHtaccess(await readFile(path.join(kit, 'previews.htaccess'), 'utf8'), {dir: previews});
  await writeFile(path.join(previews, '.htaccess'), router);
  await writeFile(path.join(previews, 'index.html'), '<!doctype html><title>Previews</title>');
  await copyFile(path.join(kit, 'share-enter.php'), path.join(previews, '_share', 'enter.php'));
  await copyFile(path.join(kit, 'hook.htaccess'), path.join(previews, '_hook', '.htaccess'));
  await writeFile(path.join(previews, '_hook', 'deploy.php'), 'hook');
  await writeFile(path.join(previews, '.well-known', 'acme-challenge', 'tok123'), 'ok\n');

  // Zwei Branch-Previews plus _standard.
  await copyFile(path.join(root, 'public/.htaccess'), path.join(previews, '.r', 'demo-1', '.htaccess'));
  await writeFile(path.join(previews, '.r', 'demo-1', 'index.html'), '<!doctype html><title>Branch Demo</title>');
  await writeFile(path.join(previews, '.r', 'demo-1', 'kontakt', 'index.html'), '<!doctype html><title>Kontakt Branch Demo</title>');
  await symlink('.r/demo-1', path.join(previews, 'demo'));

  await copyFile(path.join(root, 'public/.htaccess'), path.join(previews, '.r', 'zwei-1', '.htaccess'));
  await writeFile(path.join(previews, '.r', 'zwei-1', 'index.html'), '<!doctype html><title>Standard Branch Zwei</title>');
  await symlink('.r/zwei-1', path.join(previews, 'zwei'));
  await symlink('zwei', path.join(previews, '_standard'));

  // Zwei Share-Momentaufnahmen: eine mit Release-.htaccess, eine minimal ohne eigene .htaccess.
  const tokenA = 'share_token_valid_aaaaaaaaaaaaaaaaaaaa';
  const hashA = sha256(tokenA);
  const snapA = path.join(previews, '_shares', hashA);
  await mkdir(path.join(snapA, 'kontakt'), {recursive: true});
  await mkdir(path.join(snapA, '_astro'), {recursive: true});
  await copyFile(path.join(root, 'public/.htaccess'), path.join(snapA, '.htaccess'));
  await writeFile(path.join(snapA, 'index.html'), '<!doctype html><title>Snapshot A</title>');
  await writeFile(path.join(snapA, 'kontakt', 'index.html'), '<!doctype html><title>Kontakt Snapshot A</title>');
  await writeFile(path.join(snapA, '_astro', 'app.AbCdEf12.js'), 'console.log(1);');
  await writeFile(path.join(previews, '_shares', '.meta', `${hashA}.json`), JSON.stringify({
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
  }));

  const tokenMinimal = 'share_token_minimal_bbbbbbbbbbbbbbbbbb';
  const hashMinimal = sha256(tokenMinimal);
  const snapMinimal = path.join(previews, '_shares', hashMinimal);
  await mkdir(snapMinimal, {recursive: true});
  await writeFile(path.join(snapMinimal, 'index.html'), '<!doctype html><title>Minimal Snapshot</title>');
  await writeFile(path.join(snapMinimal, 'asset.txt'), 'hello-share');

  const port = await freePort();
  const required = ['mpm_event', 'unixd', 'authz_core', 'dir', 'headers', 'rewrite', 'mime'];
  const config = [
    `ServerRoot "${folder}"`,
    'ServerName preview.flyingstars.art',
    `Listen 127.0.0.1:${port}`,
    `PidFile "${folder}/httpd.pid"`,
    `ErrorLog "${folder}/error.log"`,
    ...required.map((name) => `LoadModule ${name}_module "${APACHE_MODULES}/mod_${name}.so"`),
    `<Directory "${previews}">`,
    'AllowOverride All',
    'Options FollowSymLinks',
    'Require all granted',
    '<Files "enter.php">',
    'Header always set X-Test-Enter "1"',
    'Header always set X-Test-QS "expr=%{QUERY_STRING}"',
    '</Files>',
    '</Directory>',
    `<VirtualHost 127.0.0.1:${port}>`,
    'ServerName preview.flyingstars.art',
    `DocumentRoot "${previews}"`,
    '</VirtualHost>',
  ].join('\n');

  const confPath = path.join(folder, 'httpd.conf');
  await writeFile(confPath, config);
  const child = spawn(HTTPD, ['-f', confPath, '-DFOREGROUND'], {stdio: ['ignore', 'ignore', 'pipe']});
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  t.after(async () => {
    child.kill('SIGTERM');
    await new Promise((resolve) => (child.exitCode !== null ? resolve() : child.on('exit', resolve)));
    await rm(folder, {recursive: true, force: true});
  });

  for (let i = 0; i < 100; i += 1) {
    try {
      await request(port, 'preview.flyingstars.art', '/__branches');
      return {port, previews, tokenA, hashA, hashMinimal};
    } catch {
      await new Promise((r) => setTimeout(r, 50));
    }
  }
  throw Error(`Apache startet nicht: ${stderr}`);
}

test('Apache 2.4 previews.htaccess: _shares-Sperre, __share-Rewrite, fss-Vorrang, Revoked-Fallback und __branch löscht fss', async (t) => {
  const apache = await startPreviewApache(t);
  if (!apache) return;
  const get = (target, headers = {}) => request(apache.port, 'preview.flyingstars.art', target, headers);

  // 1. Direkter Zugriff auf _share/ und _shares/ immer 404 (auch URL-kodiert, mit gültigem fss-/fsb-Cookie oder anderem Host).
  for (const target of [
    '/_share', '/_share/', '/_share/enter.php', `/_share/enter.php?t=${apache.tokenA}`,
    '/_shares', '/_shares/', `/_shares/.meta/${apache.hashA}.json`,
    `/_shares/${apache.hashA}/`, `/_shares/${apache.hashA}/index.html`,
    `//_shares/${apache.hashA}/index.html`, '//_share/enter.php',
    `/%5fshares/${apache.hashA}/`, `/_%73hares/${apache.hashA}/index.html`, '/%5fshare/enter.php',
  ]) {
    for (const headers of [{}, {Cookie: `fss=${apache.hashA}`}, {Cookie: 'fsb=demo'}]) {
      const res = await get(target, headers);
      assert.equal(res.status, 404, `${target} ${JSON.stringify(headers)}`);
      assert.equal(res.headers['referrer-policy'], 'no-referrer', target);
      assert.equal(res.headers['x-robots-tag'], 'noindex, nofollow', target);
    }
  }
  assert.equal((await request(apache.port, 'www.preview.flyingstars.art', `/__share/${apache.tokenA}/`)).status, 404);
  assert.equal((await request(apache.port, 'www.preview.flyingstars.art', `/_shares/${apache.hashA}/`)).status, 404);

  // 2. __share/<token> schreibt intern auf _share/enter.php um (auch wenn fsb/_standard/fss aktiv sind).
  for (const [target, expectedQs] of [
    [`/__share/${apache.tokenA}`, `t=${apache.tokenA}&p=`],
    [`/__share/${apache.tokenA}/`, `t=${apache.tokenA}&p=`],
    [`/__share/${apache.tokenA}/kontakt/`, `t=${apache.tokenA}&p=kontakt/`],
    [`/__share/${apache.tokenA}/kontakt/?src=mail&a=1`, `t=${apache.tokenA}&p=kontakt/&src=mail&a=1`],
    ['/__share/kurz', ''],
    ['/__share/', ''],
    ['/__share', ''],
    [`/__share/${apache.tokenA}/%5Cevil.com`, ''],
  ]) {
    const res = await get(target, {Cookie: `fsb=demo; fss=${'f'.repeat(64)}`});
    assert.equal(res.status, 200, target);
    assert.equal(res.headers['x-test-enter'], '1', target);
    assert.equal(res.headers['x-test-qs'], expectedQs, target);
    assert.equal(res.headers['referrer-policy'], 'no-referrer', target);
  }

  // 3. fss-Cookie hat Vorrang vor fsb und _standard; Schrägstrich-301, Assets und Snapshot ohne eigene .htaccess funktionieren.
  const snapHome = await get('/', {Cookie: `fsb=demo; fss=${apache.hashA}`});
  assert.equal(snapHome.status, 200);
  assert.match(snapHome.body, /<title>Snapshot A<\/title>/);
  assert.equal(snapHome.headers['referrer-policy'], 'no-referrer');
  assert.equal(snapHome.headers['x-robots-tag'], 'noindex, nofollow');
  assert.equal(snapHome.headers['cache-control'], 'private, no-cache');
  assert.match(snapHome.headers.vary ?? '', /\bCookie\b/);

  const snapSub = await get('/kontakt/', {Cookie: `fsb=demo; fss=${apache.hashA}`});
  assert.equal(snapSub.status, 200);
  assert.match(snapSub.body, /Kontakt Snapshot A/);

  const snapSlash = await get('/kontakt', {Cookie: `fss=${apache.hashA}`});
  assert.equal(snapSlash.status, 301);
  assert.equal(snapSlash.headers.location, 'http://preview.flyingstars.art/kontakt/');

  const snapAsset = await get('/_astro/app.AbCdEf12.js', {Cookie: `fss=${apache.hashA}`});
  assert.equal(snapAsset.status, 200);
  assert.equal(snapAsset.headers['cache-control'], 'public, max-age=31536000, immutable');

  const snapMissing = await get('/gibt-es-nicht/', {Cookie: `fss=${apache.hashA}`});
  assert.equal(snapMissing.status, 404);

  // Minimaler Snapshot ohne eigene .htaccess läuft nicht in eine Schleife oder 404.
  const minHome = await get('/', {Cookie: `fsb=demo; fss=${apache.hashMinimal}`});
  assert.equal(minHome.status, 200);
  assert.match(minHome.body, /Minimal Snapshot/);
  const minAsset = await get('/asset.txt', {Cookie: `fsb=demo; fss=${apache.hashMinimal}`});
  assert.equal(minAsset.status, 200);
  assert.equal(minAsset.body, 'hello-share');

  // Übersicht, ACME und Hook bleiben trotz fss-Cookie erreichbar.
  assert.match((await get('/__branches', {Cookie: `fss=${apache.hashA}`})).body, /<title>Previews<\/title>/);
  assert.equal((await get('/.well-known/acme-challenge/tok123', {Cookie: `fss=${apache.hashA}`})).status, 200);
  assert.equal((await get('/_hook/deploy.php', {Cookie: `fss=${apache.hashA}`})).body, 'hook');

  // 4. Widerrufenes / abgelaufenes fss-Cookie fällt NICHT auf fsb oder _standard zurück, sondern geht an enter.php?expired=1.
  const staleHash = '0'.repeat(64);
  for (const target of ['/', '/kontakt/', '/_astro/app.AbCdEf12.js']) {
    const res = await get(target, {Cookie: `fsb=demo; fss=${staleHash}`});
    assert.equal(res.status, 200, target);
    assert.equal(res.headers['x-test-enter'], '1', `${target} geht an enter.php`);
    assert.equal(res.headers['x-test-qs'], 'expired=1', `${target} trägt expired=1`);
  }

  // Gelöschtes/ungültiges Cookie (fss=none) blockiert NICHT den Branch- oder Standard-Fallback.
  assert.match((await get('/', {Cookie: 'fsb=demo; fss=none'})).body, /<title>Branch Demo<\/title>/);
  assert.match((await get('/', {Cookie: 'fss=none'})).body, /<title>Standard Branch Zwei<\/title>/);

  // 5. __branch/ löscht fss-Cookie (ohne bestehendes fss bleibt fsb= erster Set-Cookie-Header für Abwärtskompatibilität).
  const switchClean = await get('/__branch/demo/');
  assert.equal(switchClean.status, 302);
  assert.match(String(switchClean.headers['set-cookie']), /^fsb=demo;/);
  assert.ok(switchClean.headers['set-cookie'].some((c) => /^fss=none;/.test(c)), 'Domain-fss wird abgelaufen gesetzt');

  const switchFromShare = await get('/__branch/demo/kontakt/', {Cookie: `fss=${apache.hashA}`});
  assert.equal(switchFromShare.status, 302);
  assert.equal(switchFromShare.headers.location, 'http://preview.flyingstars.art/kontakt/');
  assert.ok(
    switchFromShare.headers['set-cookie'].some((c) => c === 'fss=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax'),
    `Host-only fss-Löschung erwartet: ${JSON.stringify(switchFromShare.headers['set-cookie'])}`,
  );
  assert.ok(switchFromShare.headers['set-cookie'].some((c) => /^fsb=demo;/.test(c)));

  const switchFromShareHttps = await get('/__branch/', {
    Cookie: `fss=${apache.hashA}`,
    'X-Forwarded-Proto': 'https',
  });
  assert.equal(switchFromShareHttps.status, 302);
  assert.ok(
    switchFromShareHttps.headers['set-cookie'].some((c) => c === 'fss=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure'),
    `Secure Host-only fss-Löschung erwartet: ${JSON.stringify(switchFromShareHttps.headers['set-cookie'])}`,
  );
  assert.ok(switchFromShareHttps.headers['set-cookie'].some((c) => /^fsb=none;/.test(c)));
});

test('share-enter.php: gültiger Token (302 + Cookie + Header), abgelaufen (410), widerrufen/ungültig (404), Pfad-Validierung', {
  skip: hasCmd(PHP) ? false : 'PHP-CLI fehlt',
}, async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'fs-share-php-'));
  const docroot = path.join(dir, 'www', '_share');
  const sharesRoot = path.join(dir, 'www', '_shares');
  const outsideFile = path.join(dir, 'outside.html');
  await mkdir(docroot, {recursive: true});
  await mkdir(path.join(sharesRoot, '.meta'), {recursive: true});
  await copyFile(path.join(kit, 'share-enter.php'), path.join(docroot, 'enter.php'));
  await writeFile(outsideFile, 'secret');

  const validToken = 'AbCdEf0123456789_-ValidToken';
  const validHash = sha256(validToken);
  await mkdir(path.join(sharesRoot, validHash), {recursive: true});
  await writeFile(path.join(sharesRoot, validHash, 'index.html'), '<h1>Valid</h1>');
  await writeFile(path.join(sharesRoot, '.meta', `${validHash}.json`), JSON.stringify({
    expiresAt: new Date(Date.now() + 7200_000).toISOString(),
  }));

  const expiredToken = 'ExpiredToken_0123456789_abcd';
  const expiredHash = sha256(expiredToken);
  await mkdir(path.join(sharesRoot, expiredHash), {recursive: true});
  await writeFile(path.join(sharesRoot, expiredHash, 'index.html'), '<h1>Expired</h1>');
  await writeFile(path.join(sharesRoot, '.meta', `${expiredHash}.json`), JSON.stringify({
    expiresAt: new Date(Date.now() - 60_000).toISOString(),
  }));

  const noSnapToken = 'NoSnapshotToken_0123456789ab';
  const noSnapHash = sha256(noSnapToken);
  await writeFile(path.join(sharesRoot, '.meta', `${noSnapHash}.json`), JSON.stringify({
    expiresAt: new Date(Date.now() + 7200_000).toISOString(),
  }));

  const symlinkToken = 'SymlinkEscapeToken_012345678';
  const symlinkHash = sha256(symlinkToken);
  await mkdir(path.join(sharesRoot, symlinkHash), {recursive: true});
  await symlink(outsideFile, path.join(sharesRoot, symlinkHash, 'index.html'));
  await writeFile(path.join(sharesRoot, '.meta', `${symlinkHash}.json`), JSON.stringify({
    expiresAt: new Date(Date.now() + 7200_000).toISOString(),
  }));

  const port = await freePort();
  const server = spawn(PHP, ['-S', `127.0.0.1:${port}`, '-t', docroot], {
    env: {...process.env, FLYINGSTARS_SHARES_ROOT: sharesRoot},
    stdio: 'ignore',
  });

  const get = (query, headers = {}) => request(port, headers.Host || '127.0.0.1', `/enter.php${query}`, headers);
  const assertSecurityHeaders = (res, label) => {
    assert.equal(res.headers['x-robots-tag'], 'noindex, nofollow', label);
    assert.equal(res.headers['referrer-policy'], 'no-referrer', label);
    assert.equal(res.headers['cache-control'], 'private, no-store', label);
    assert.equal(res.headers['x-content-type-options'], 'nosniff', label);
  };

  try {
    await until(async () => {
      try { await get(''); return true; } catch { return false; }
    });

    // 1. Gültiger Token + tiefer Pfad + Query-Parameter (t & p werden nicht weitergeleitet, auch nicht bei QSA-Duplikaten).
    const ok = await get(`?t=${validToken}&p=kontakt/&src=mail&k=1&t=spoof&p=spoof`);
    assert.equal(ok.status, 302);
    assert.equal(ok.headers.location, '/kontakt/?src=mail&k=1');
    assertSecurityHeaders(ok, 'valid');
    const cookies = ok.headers['set-cookie'] ?? [];
    const fssCookie = cookies.find((c) => c.startsWith(`fss=${validHash};`));
    assert.ok(fssCookie, `fss-Cookie fehlt: ${JSON.stringify(cookies)}`);
    assert.match(fssCookie, /Path=\//);
    assert.match(fssCookie, /Max-Age=(71\d\d|7200)\b/);
    assert.match(fssCookie, /HttpOnly/);
    assert.match(fssCookie, /SameSite=Lax/);
    assert.doesNotMatch(fssCookie, /Secure/, 'HTTP lokal ohne Secure');
    assert.ok(cookies.some((c) => /^fsb=none;.*Max-Age=0/.test(c)), 'fsb wird geleert');

    // 2. HTTPS über Proxy (X-Forwarded-Proto: https) setzt Secure und räumt Domain-fsb auf preview.flyingstars.art ab.
    const okHttps = await get(`?t=${validToken}&p=`, {
      Host: 'preview.flyingstars.art',
      'X-Forwarded-Proto': 'https',
    });
    assert.equal(okHttps.status, 302);
    assert.equal(okHttps.headers.location, '/');
    assert.ok(okHttps.headers['set-cookie'].some((c) => c.startsWith(`fss=${validHash};`) && /; Secure$/.test(c)));
    assert.ok(okHttps.headers['set-cookie'].some((c) => c.startsWith('fsb=none; Domain=preview.flyingstars.art;') && /; Secure$/.test(c)));

    // 3. Path-Traversal, Open-Redirect und Steuerzeichen werden verworfen → sicherer Rückfall auf '/'.
    for (const badPath of [
      '../secret', 'a/../b', '/evil', '//evil.com', '\\evil.com', 'a\\b',
      'https://evil.com', 'javascript:alert(1)', 'a%0d%0aX-Injected:1', 'a%00b',
    ]) {
      const res = await get(`?t=${validToken}&p=${badPath}`);
      assert.equal(res.status, 302, badPath);
      assert.equal(res.headers.location, '/', `unsicherer Pfad verworfen: ${badPath}`);
    }

    // 4. Abgelaufener Token → 410 Gone, löscht fss-Cookie, deutsche Fehlerseite.
    const expired = await get(`?t=${expiredToken}&p=kontakt/`);
    assert.equal(expired.status, 410);
    assertSecurityHeaders(expired, 'expired');
    assert.ok(expired.headers['set-cookie'].includes('fss=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax'));
    assert.match(expired.body, /Dieser Vorschau-Link ist nicht mehr gültig/);
    assert.match(expired.body, /Die Momentaufnahme ist abgelaufen oder wurde deaktiviert\. Bitte einen neuen Vorschau-Link anfordern\./);
    assert.match(expired.body, /noindex, nofollow/);

    // 5. Fehlender, widerrufener, zu kurzer Token oder Symlink-Ausbruch → 404 Not Found + Cookie löschen.
    for (const query of [
      `?t=${'x'.repeat(24)}`,
      `?t=${noSnapToken}`,
      `?t=${symlinkToken}`,
      '?t=zu-kurz',
      '?t=ungueltig!zeichen0123456789',
      '?t[]=array',
      '',
    ]) {
      const res = await get(query);
      assert.equal(res.status, 404, query);
      assertSecurityHeaders(res, query);
      assert.ok(res.headers['set-cookie'].includes('fss=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax'), query);
      assert.match(res.body, /Dieser Vorschau-Link ist nicht mehr gültig/, query);
    }

    // 6. Stale fss-Cookie über ?expired=1: 410 wenn abgelaufene Metadaten existieren, 404 wenn gelöscht/widerrufen.
    const staleExpired = await get('?expired=1', {Cookie: `fss=${expiredHash}`});
    assert.equal(staleExpired.status, 410);
    assert.ok(staleExpired.headers['set-cookie'].includes('fss=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax'));

    const staleRevoked = await get('?expired=1', {Cookie: `fss=${'9'.repeat(64)}`});
    assert.equal(staleRevoked.status, 404);
    assert.ok(staleRevoked.headers['set-cookie'].includes('fss=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax'));

    // 7. FLYINGSTARS_SHARE_BASE (z. B. /_pvtest/) per php-cgi prüfen.
    if (hasCmd('php-cgi')) {
      const cgi = spawnSync('php-cgi', [path.join(docroot, 'enter.php')], {
        encoding: 'utf8',
        env: {
          ...process.env,
          REDIRECT_STATUS: '200',
          SCRIPT_FILENAME: path.join(docroot, 'enter.php'),
          REQUEST_METHOD: 'GET',
          QUERY_STRING: `t=${validToken}&p=kontakt/&src=probe`,
          FLYINGSTARS_SHARES_ROOT: sharesRoot,
          FLYINGSTARS_SHARE_BASE: '/_pvtest/',
        },
      });
      assert.equal(cgi.status, 0, cgi.stderr);
      assert.match(cgi.stdout, /^Status:\s*302\b/m);
      assert.match(cgi.stdout, /^Location:\s*\/_pvtest\/kontakt\/\?src=probe\r?$/m);
      assert.match(cgi.stdout, new RegExp(`^Set-Cookie:\\s*fss=${validHash}; Path=/_pvtest/; Max-Age=\\d+; HttpOnly; SameSite=Lax\\r?$`, 'm'));
    }
  } finally {
    server.kill();
    await rm(dir, {recursive: true, force: true});
  }
});

test('remote-setup.sh: legt _shares, _shares/.meta, _share (755) und enter.php (644) idempotent an', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'fs-remote-setup-'));
  const home = path.join(dir, 'home');
  const webroot = path.join(home, 'public_html');
  const origin = path.join(dir, 'origin.git');
  const dev = path.join(dir, 'dev');
  const binDir = path.join(dir, 'bin');
  const git = (cwd, ...args) => {
    const r = spawnSync('git', args, {cwd, encoding: 'utf8'});
    assert.equal(r.status, 0, r.stderr);
  };
  try {
    await mkdir(webroot, {recursive: true});
    await mkdir(binDir, {recursive: true});
    git(dir, 'init', '--quiet', '--bare', origin);
    git(dir, 'init', '--quiet', '-b', 'main', dev);
    git(dev, 'config', 'user.email', 't@example.invalid');
    git(dev, 'config', 'user.name', 't');
    await writeFile(path.join(dev, 'README.md'), 'test\n');
    git(dev, 'add', '.');
    git(dev, 'commit', '--quiet', '-m', 'init');
    git(dev, 'push', '--quiet', origin, 'main');

    let envPath = process.env.PATH;
    if (!hasCmd('flock')) {
      await writeFile(path.join(binDir, 'flock'), '#!/bin/sh\nexit 0\n');
      await chmod(path.join(binDir, 'flock'), 0o755);
      envPath = `${binDir}:${envPath}`;
    }

    const kitCopy = path.join(dir, 'deploy-kit');
    await cp(kit, kitCopy, {recursive: true});

    const env = {...process.env, HOME: home, PATH: envPath};
    const run = () => spawnSync('sh', [path.join(kitCopy, 'remote-setup.sh'), '--skip-npm', '--repo', origin], {
      encoding: 'utf8',
      env,
    });

    const first = run();
    assert.equal(first.status, 0, first.stderr + first.stdout);
    const previews = path.join(webroot, '_previews');
    for (const subdir of ['_shares', '_shares/.meta', '_share']) {
      const st = await stat(path.join(previews, subdir));
      assert.ok(st.isDirectory(), subdir);
      assert.equal(st.mode & 0o777, 0o755, `${subdir} hat Modus 755`);
    }
    const enterPath = path.join(previews, '_share', 'enter.php');
    assert.equal((await stat(enterPath)).mode & 0o777, 0o644);
    assert.equal(await readFile(enterPath, 'utf8'), await readFile(path.join(kit, 'share-enter.php'), 'utf8'));
    assert.doesNotMatch(await readFile(path.join(previews, '.htaccess'), 'utf8'), /@[A-Z]+@/);

    const second = run();
    assert.equal(second.status, 0, second.stderr + second.stdout);
    assert.match(second.stdout, /unverändert: .*_previews\/_share\/enter\.php/);
  } finally {
    await rm(dir, {recursive: true, force: true});
  }
});

test('tick.sh prune_expired_shares: löscht nur abgelaufene Shares, bewahrt aktive/kaputte/fremde Einträge', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'fs-tick-shares-'));
  const home = path.join(dir, 'home');
  const webroot = path.join(dir, 'www');
  const previews = path.join(webroot, '_previews');
  const shares = path.join(previews, '_shares');
  const meta = path.join(shares, '.meta');
  const binDir = path.join(dir, 'bin');

  try {
    await mkdir(path.join(previews, '.r'), {recursive: true});
    await mkdir(path.join(previews, '.meta'), {recursive: true});
    await mkdir(binDir, {recursive: true});

    let envPath = process.env.PATH;
    if (!hasCmd('flock')) {
      await writeFile(path.join(binDir, 'flock'), '#!/bin/sh\nexit 0\n');
      await chmod(path.join(binDir, 'flock'), 0o755);
      envPath = `${binDir}:${envPath}`;
    }
    if (!hasCmd('timeout')) {
      await writeFile(path.join(binDir, 'timeout'), '#!/bin/sh\nshift\nexec "$@"\n');
      await chmod(path.join(binDir, 'timeout'), 0o755);
      envPath = `${binDir}:${envPath}`;
    }

    const env = {
      ...process.env,
      PATH: envPath,
      HOME: home,
      FLYINGSTARS_REPO: path.join(dir, 'missing-origin.git'),
      FLYINGSTARS_WEBROOT: webroot,
      FLYINGSTARS_PREVIEWS_ROOT: previews,
      AFE_SITE_ROOT: path.join(dir, 'no-clone'),
    };
    const runTick = () => {
      const r = spawnSync('sh', [path.join(kit, 'tick.sh')], {encoding: 'utf8', env});
      assert.equal(r.status, 0, r.stderr + r.stdout);
    };

    // 1. Ohne _shares/.meta läuft tick.sh fehlerfrei durch.
    runTick();

    // 2. Mit abgelaufenem, aktivem, defektem und fremdem Eintrag.
    await mkdir(meta, {recursive: true});
    const expiredHash = 'a'.repeat(64);
    const activeHash = 'b'.repeat(64);
    const corruptHash = 'c'.repeat(64);
    const branchKeep = path.join(previews, 'keep-branch.html');
    await writeFile(branchKeep, 'stay');

    for (const h of [expiredHash, activeHash, corruptHash]) {
      await mkdir(path.join(shares, h, 'sub'), {recursive: true});
      await writeFile(path.join(shares, h, 'index.html'), h);
      await writeFile(path.join(shares, h, 'sub', 'page.html'), h);
    }
    await writeFile(path.join(meta, `${expiredHash}.json`), JSON.stringify({
      expiresAt: new Date(Date.now() - 120_000).toISOString(),
    }));
    await writeFile(path.join(meta, `${activeHash}.json`), JSON.stringify({
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    }));
    await writeFile(path.join(meta, `${corruptHash}.json`), '{kaputt');
    await writeFile(path.join(meta, 'not-a-hash.json'), JSON.stringify({
      expiresAt: '2020-01-01T00:00:00Z',
    }));

    runTick();

    assert.equal(await exists(path.join(shares, expiredHash)), false, 'abgelaufener Snapshot entfernt');
    assert.equal(await exists(path.join(meta, `${expiredHash}.json`)), false, 'abgelaufene Metadatei entfernt');
    assert.equal(await exists(path.join(shares, activeHash, 'index.html')), true, 'aktiver Snapshot bleibt');
    assert.equal(await exists(path.join(meta, `${activeHash}.json`)), true, 'aktive Metadatei bleibt');
    assert.equal(await exists(path.join(shares, corruptHash, 'index.html')), true, 'defekter Eintrag unberührt');
    assert.equal(await exists(path.join(meta, 'not-a-hash.json')), true, 'fremder Dateiname unberührt');
    assert.equal(await exists(branchKeep), true, 'Dateien außerhalb _shares unberührt');

    const logText = await readFile(path.join(home, 'flyingstars', 'logs', 'tick.log'), 'utf8');
    assert.match(logText, new RegExp(`Share entfernt \\(abgelaufen\\): ${expiredHash.slice(0, 12)}`));
  } finally {
    await rm(dir, {recursive: true, force: true});
  }
});
