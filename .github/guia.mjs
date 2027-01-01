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
const fiestas = [];
// Los sitios de una lista, en el orden en que se leen.
const sitios = (html) =>
  Array.from(
    html.matchAll(/<ul class="sitios(?: tarjetas)?">(.*?)<\/ul>/gs),
    ([, lista]) => [...lista.matchAll(/<li><a href="(\/[^"]+)"/g)].map((m) => origen + m[1]),
  ).flat();
for (const url of urls) {
  const { origin, pathname } = new URL(url);
  assert.equal(origin, origen);
  // Portada, ciudad, y ficha o lista (/murcia/tardeo/); con tres tramos, solo una fiesta.
  assert.match(
    pathname,
    /^\/(?:(?:[a-z0-9-]+\/){0,2}|[a-z0-9-]+\/fiestas\/[a-z0-9-]+\/)$/,
  );
  const html = leer(pathname.slice(1) + 'index.html');
  assert.ok(html.includes('rel="canonical" href="' + url + '"'), url);
  assert.doesNotMatch(html, /noindex|\bsb_secret_|\bservice_role\b/i);
  // El contador nuevo no sale hasta que el owner lo diga.
  assert.ok(!html.includes('clics.js'), url);
  if (pathname === '/') continue;
  // Pone la casilla «Permitir estadísticas».
  assert.ok(html.includes('src="/assets/guia.js"'), url);
  assert.equal(html.match(/<h1[ >]/g)?.length, 1, url);
  const ld = JSON.parse(
    html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1],
  );
  assert.equal(ld['@graph'][0]['@type'], 'BreadcrumbList');
  for (const [, ruta] of html.matchAll(/(?:(?:href|src|srcset)="|url\()(\/[^")]*)/g)) {
    const archivo = new URL(ruta, origen).pathname;
    if (archivo.endsWith('/')) enlazadas.add(origen + archivo);
    assert.ok(
      existsSync(
        archivo.slice(1) + (archivo.endsWith('/') ? 'index.html' : ''),
      ),
      url + ' → ' + ruta,
    );
  }
  // Nada de 3D, y un dibujo nunca sale sin decir que lo es.
  assert.doesNotMatch(html, /assets\/img\/(?:noche|ambiente)-/, url);
  for (const [, pie] of html.matchAll(/venue_covers[^>]+><figcaption>(.*?)</g))
    assert.equal(pie, 'Ilustración de NOTT hecha con IA', url);
  const tramos = pathname.split('/').length - 2;
  const ciudad = '/' + pathname.split('/')[1] + '/';
  if (tramos > 1) assert.ok(destinos.has(origen + ciudad), url);
  if (tramos === 3) {
    const [, fiesta] = ld['@graph'];
    assert.equal(fiesta['@type'], 'MusicEvent', url);
    assert.ok(Date.parse(fiesta.startDate), url);
    assert.ok(
      fiesta.startDate.startsWith(html.match(/data-caduca="([\d-]+)"/)[1]),
      url,
    );
    assert.ok(html.includes(fiesta.offers.url.replaceAll('&', '&amp;')), url);
    assert.ok(fiesta.location.url.startsWith(origen + ciudad), url);
    fiestas.push([url, fiesta.location]);
    continue;
  }
  const lista = sitios(html);
  if (tramos === 2) {
    // Un local sale en la lista de su ciudad. Lo que no sale es una página de tema, sin datos de local.
    if (sitios(leer(ciudad.slice(1) + 'index.html')).includes(url)) {
      const [, local] = ld['@graph'];
      assert.equal(local.url, url);
      assert.ok(local.name && local.address.addressLocality, url);
      assert.ok(html.includes('Esta no es la web del local'), url);
      fichas.set(url, local);
    } else {
      assert.equal(ld['@graph'].length, 1, url);
      assert.ok(lista.length, url);
      for (const sala of lista) {
        assert.ok(sala.startsWith(origen + ciudad), url);
        fiestas.push([url, { url: sala }]);
      }
    }
    continue;
  }
  const deGoogle = ld['@graph'].find((n) => n['@type'] === 'ItemList');
  if (deGoogle) {
    assert.ok(lista.length >= 3, url);
    assert.equal(deGoogle.itemListElement.length, lista.length, url);
    deGoogle.itemListElement.forEach(({ position, item }, i) => {
      assert.equal(position, i + 1, url);
      assert.equal(item.url, lista[i], url);
      elementos.push(item);
    });
  }
}
for (const item of elementos) {
  const ficha = fichas.get(item.url);
  assert.ok(ficha, item.url);
  assert.equal(item.name, ficha.name, item.url);
  assert.deepEqual(item.address, ficha.address, item.url);
  assert.deepEqual(item.image, ficha.image, item.url);
}
for (const [url, sala] of fiestas) {
  const ficha = fichas.get(sala.url);
  assert.ok(ficha, url + ' → ' + sala.url);
  if (!sala.name) continue;
  assert.equal(sala.name, ficha.name, url);
  assert.deepEqual(sala.address, ficha.address, url);
}
for (const url of urls) assert.ok(enlazadas.has(url), url);
console.log(
  urls.length + ' URL canónicas, con enlaces y sin noindex. ' + fichas.size + ' locales.',
);
