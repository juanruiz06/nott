import { readFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';

const leer = (ruta) => readFileSync(ruta, 'utf8');
const origen = 'https://nott.es';
const mapa = leer('sitemap.xml');
const urls = [...mapa.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
const destinos = new Set(urls);
assert.equal(destinos.size, urls.length);
assert.ok(destinos.has(origen + '/salir/'));
assert.ok(leer('robots.txt').includes('Sitemap: ' + origen + '/sitemap.xml'));
assert.ok(leer('index.html').includes('href="/salir/"'));
const enlazadas = new Set([origen + '/']);
for (const url of urls) {
  const { origin, pathname } = new URL(url);
  assert.equal(origin, origen);
  assert.match(pathname, /^\/(?:[a-z0-9-]+\/){0,2}$/);
  const html = leer(pathname.slice(1) + 'index.html');
  assert.ok(html.includes('rel="canonical" href="' + url + '"'), url);
  assert.doesNotMatch(html, /noindex|\bsb_secret_|\bservice_role\b/i);
  if (pathname === '/') continue;
  assert.equal(html.match(/<h1>/g)?.length, 1, url);
  const ld = JSON.parse(
    html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1],
  );
  assert.equal(ld['@graph'][0]['@type'], 'BreadcrumbList');
  for (const [, ruta] of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
    const archivo = new URL(ruta, origen).pathname;
    if (archivo.endsWith('/')) enlazadas.add(origen + archivo);
    assert.ok(
      existsSync(
        archivo.slice(1) + (archivo.endsWith('/') ? 'index.html' : ''),
      ),
      url + ' → ' + ruta,
    );
  }
  if (pathname.split('/').length === 4) {
    assert.ok(destinos.has(origen + '/' + pathname.split('/')[1] + '/'));
    assert.equal(ld['@graph'][1].url, url);
    assert.ok(html.includes('/v/?i='));
  }
}
for (const url of urls) assert.ok(enlazadas.has(url), url);
console.log(urls.length + ' URL canónicas, con enlaces y sin noindex.');
