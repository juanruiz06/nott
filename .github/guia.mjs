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
const fichas = new Map();
const elementos = [];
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
    fichas.set(url, ld['@graph'][1]);
    continue;
  }
  for (const [, id, cantidad] of html.matchAll(
    /href="#([a-z-]+)">[^<]*<span>([0-9]+)<\/span>/g,
  )) {
    const partes = html.split('id="' + id + '"');
    assert.equal(partes.length, 2, url + '#' + id);
    const seccion = partes[1].split('</section>')[0];
    assert.equal(seccion.match(/class="tarjeta"/g)?.length, Number(cantidad), url);
  }
  const lista = ld['@graph'].find((n) => n['@type'] === 'ItemList');
  if (lista) {
    const tarjetas = Array.from(
      html.matchAll(/class="tarjeta" href="([^"]+)"/g),
      (m) => origen + m[1],
    );
    assert.ok(tarjetas.length >= 3, url);
    assert.equal(lista.itemListElement.length, tarjetas.length, url);
    lista.itemListElement.forEach(({ position, item }, i) => {
      assert.equal(position, i + 1, url);
      assert.equal(item.url, tarjetas[i], url);
      elementos.push(item);
    });
  }
}
for (const item of elementos) {
  const ficha = fichas.get(item.url);
  assert.ok(ficha, item.url);
  assert.equal(item.name, ficha.name, item.url);
  assert.deepEqual(item.address, ficha.address, item.url);
  assert.match(item.image, /^https:\/\//, item.url);
  assert.equal(item.image, ficha.image, item.url);
}
for (const url of urls) assert.ok(enlazadas.has(url), url);
console.log(urls.length + ' URL canónicas, con enlaces y sin noindex.');
