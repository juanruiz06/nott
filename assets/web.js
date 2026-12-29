// Pone al día la agenda sin volver a publicar: quita lo que ya ha pasado y dice qué es hoy.
// Sin JavaScript se ven todas las fechas y todos los enlaces.
// La noche del sábado sigue siendo sábado hasta las seis de la mañana, según el reloj de Madrid.
const reloj = new Date().toLocaleString('sv', { timeZone: 'Europe/Madrid' });
const madrid = Date.parse(reloj.replace(' ', 'T') + 'Z') - 6 * 3600_000;
const dia = (sumar) => new Date(madrid + sumar * 86400_000).toISOString().slice(0, 10);
const hoy = dia(0);
const cercanos = { [hoy]: 'Hoy', [dia(1)]: 'Mañana' };

for (const e of document.querySelectorAll('[data-dia]')) if (e.dataset.dia < hoy) e.remove();
for (const e of document.querySelectorAll('[data-agenda]'))
  if (!e.querySelector('[data-dia]')) e.remove();
// En una sala, lo de «Ver más» sube al hueco de lo que ya ha pasado.
for (const mas of document.querySelectorAll('[data-agenda] > details')) {
  const lista = mas.previousElementSibling;
  const resto = [...mas.querySelectorAll('li')];
  lista.append(...resto.splice(0, 8 - lista.children.length));
  if (resto.length) mas.querySelector('summary').textContent = `Ver ${resto.length} más`;
  else mas.remove();
}
for (const e of document.querySelectorAll('[data-fecha]')) {
  const cerca = cercanos[e.dataset.fecha];
  if (cerca && 'corta' in e.dataset) e.textContent = cerca;
  else if (cerca) e.textContent = cerca + ', ' + e.textContent.toLowerCase();
}
for (const e of document.querySelectorAll('[data-caduca]'))
  if (e.dataset.caduca < hoy) {
    e.querySelector('.pasada').hidden = false;
    e.querySelector('.venta')?.remove();
  }

const texto = (fecha, opciones) =>
  new Date(fecha).toLocaleDateString('es', { ...opciones, timeZone: 'UTC' });
const conMayuscula = (t) => t[0].toUpperCase() + t.slice(1);
// En Navidad, Año Nuevo y Reyes nadie abre como un día cualquiera.
const senalado = /-(12-2[45]|12-31|01-0[156])$/;

function porDias(agenda) {
  const tira = agenda.querySelector('.tira');
  const abren = agenda.querySelector('.abren');
  const rejilla = abren.querySelector('.rejilla');
  const secciones = new Map([...agenda.querySelectorAll('.dia')].map((s) => [s.dataset.dia, s]));
  const sitios = [...document.querySelectorAll('.lista [data-abre]')];
  // De 0, lunes, a 6, domingo.
  const semana = (d) => (new Date(d).getUTCDay() + 6) % 7;
  const suyos = (d) =>
    senalado.test(d) ? [] : sitios.filter((s) => s.dataset.abre.includes(semana(d)));
  // Dos semanas seguidas y, después, solo los días con algo.
  const dias = [
    ...new Set([...Array.from({ length: 14 }, (_, i) => dia(i)), ...secciones.keys()]),
  ].filter((d) => secciones.has(d) || suyos(d).length);
  if (!dias.length) return agenda.remove();

  const botones = dias.map((d) => {
    const b = document.createElement('button');
    const numero = document.createElement('b');
    numero.textContent = new Date(d).getUTCDate();
    b.type = 'button';
    b.append(d === hoy ? 'Hoy' : texto(d, { weekday: 'short' }), numero);
    b.classList.toggle('hay', secciones.has(d));
    b.setAttribute('aria-label', texto(d, { weekday: 'long', day: 'numeric', month: 'long' }));
    b.addEventListener('click', () => ver(d));
    return b;
  });
  tira.append(...botones);
  function ver(d) {
    for (const [cual, s] of secciones) s.classList.toggle('elegido', cual === d);
    const abiertos = suyos(d);
    abren.hidden = !abiertos.length;
    const nombre = texto(d, { weekday: 'long' }).replace(/([^s])$/, '$1s');
    abren.querySelector('h3').textContent = `Abren los ${nombre}`;
    // Doce, y el resto a un toque.
    const copias = abiertos.map((s) => s.cloneNode(true));
    const mas = document.createElement('button');
    mas.type = 'button';
    mas.textContent = `Ver los ${copias.length}`;
    mas.addEventListener('click', () => {
      rejilla.append(...copias.slice(12));
      mas.remove();
    });
    rejilla.replaceChildren(...copias.slice(0, 12));
    rejilla.scrollLeft = 0;
    abren.querySelector('button')?.remove();
    if (copias.length > 12) abren.append(mas);
    botones.forEach((b, i) => {
      b.setAttribute('aria-pressed', dias[i] === d);
      // Se mueve la tira y no la página.
      if (dias[i] === d) tira.scrollLeft = b.offsetLeft - tira.clientWidth / 2 + b.offsetWidth / 2;
    });
  }
  agenda.hidden = false;
  // Un enlace a un día concreto abre ese día. Si no, el primero con una fiesta apuntada.
  const pedido = location.hash.replace('#d-', '');
  ver(dias.includes(pedido) ? pedido : (dias.find((d) => secciones.has(d)) ?? dias[0]));
}
for (const agenda of document.querySelectorAll('[data-dias].agenda')) porDias(agenda);

function porMeses(grupo) {
  const secciones = [...grupo.parentElement.querySelectorAll('.fila')];
  const meses = [...new Set(secciones.map((s) => s.dataset.dia.slice(0, 7)))];
  if (meses.length < 2) return;
  const pedido = location.hash.replace('#d-', '').slice(0, 7);
  const botones = meses.map((mes) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = conMayuscula(texto(mes, { month: 'long' }));
    b.addEventListener('click', () => ver(mes));
    return b;
  });
  function ver(mes) {
    for (const s of secciones) s.hidden = !s.dataset.dia.startsWith(mes);
    botones.forEach((b, i) => b.setAttribute('aria-pressed', meses[i] === mes));
  }
  grupo.append(...botones);
  grupo.hidden = false;
  ver(meses.includes(pedido) ? pedido : meses[0]);
}
for (const grupo of document.querySelectorAll('.meses')) porMeses(grupo);

// La ciudad que eliges se recuerda en este navegador y no sale de él.
const CLAVE = 'nott.guia.ciudad';
function recordar(slug) {
  try {
    localStorage.setItem(CLAVE, slug);
  } catch {
    /* El navegador puede impedir guardarla. */
  }
}
const formulario = `<form class="buscar" role="search"><label for="buscar">Buscar sala, artista o ciudad</label>${document.querySelector('[data-buscar] svg').outerHTML}<input id="buscar" type="search" autocomplete="off" placeholder="Sala, artista o ciudad"></form><div class="atajos"></div><ul class="hallazgos" aria-live="polite"></ul>`;
function buscador(caja) {
  caja.innerHTML = formulario;
  const form = caja.querySelector('form');
  const campo = caja.querySelector('input');
  const lista = caja.querySelector('ul');
  const atajos = caja.querySelector('.atajos');
  const sinTildes = (t) =>
    t
      .normalize('NFD')
      .replace(/[\p{M}.]/gu, '')
      .toLowerCase();
  let descarga;
  const datos = () => (descarga ??= import('/assets/agenda-indice.js'));
  const slugDe = (ruta) => ruta.split('/')[1];

  function aviso(texto) {
    const li = document.createElement('li');
    li.className = 'aviso';
    li.textContent = texto;
    lista.replaceChildren(li);
  }
  async function buscar() {
    const pedido = campo.value;
    const texto = sinTildes(pedido.trim());
    if (texto.length < 2) return lista.replaceChildren();
    const { filas } = await datos();
    if (campo.value !== pedido) return;
    const hallados = filas
      .filter(([, , , d]) => !d || d >= hoy)
      .map((f) => [sinTildes(f[0]).search('(^|[^a-z0-9])' + texto.replace(/[^a-z0-9ñ ]/g, '.')), f])
      .filter(([sitio]) => sitio >= 0)
      .sort((a, b) => a[0] - b[0])
      .slice(0, 8);
    if (!hallados.length) return aviso('No encontramos nada con ese nombre.');
    lista.replaceChildren(
      ...hallados.map(([, [nombre, detalle, ruta]]) => {
        const li = document.createElement('li');
        const a = document.createElement('a');
        const span = document.createElement('span');
        a.href = ruta;
        span.textContent = detalle;
        a.append(nombre, span);
        a.addEventListener('click', () => recordar(slugDe(ruta)));
        li.append(a);
        return li;
      }),
    );
  }
  campo.addEventListener('focus', () => void datos().catch(() => (descarga = undefined)), {
    once: true,
  });
  campo.addEventListener(
    'input',
    () => void buscar().catch(() => aviso('No se ha podido buscar. Prueba otra vez.')),
  );
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    lista.querySelector('a')?.click();
  });

  if (navigator.geolocation) {
    const cerca = document.createElement('button');
    cerca.type = 'button';
    cerca.textContent = 'Cerca de mí';
    atajos.append(cerca);
    cerca.addEventListener('click', () => {
      cerca.disabled = true;
      const fallo = () => {
        cerca.disabled = false;
        aviso('No hemos podido saber dónde estás. Escribe tu ciudad.');
      };
      // La posición se compara aquí mismo y no se envía a nadie.
      navigator.geolocation.getCurrentPosition(async ({ coords }) => {
        try {
          const { centros } = await datos();
          const lejos = ([, lat, lon]) =>
            Math.hypot(
              lat - coords.latitude,
              (lon - coords.longitude) * Math.cos((coords.latitude * Math.PI) / 180),
            );
          const [slug] = centros.reduce((a, b) => (lejos(a) <= lejos(b) ? a : b));
          recordar(slug);
          location.href = '/' + slug + '/';
        } catch {
          fallo();
        }
      }, fallo);
    });
  }
  try {
    const mia = localStorage.getItem(CLAVE);
    const enlace =
      mia &&
      document.querySelector(
        `footer a[href="/${CSS.escape(mia)}/"], [data-ciudad="${CSS.escape(mia)}"]`,
      );
    if (enlace) atajos.append(enlace.cloneNode(true));
  } catch {
    /* Sin acceso a lo guardado, se elige ciudad cada vez. */
  }
  return campo;
}
for (const a of document.querySelectorAll('[data-ciudad]'))
  a.addEventListener('click', () => recordar(a.dataset.ciudad));

// Se busca sin salir de la página. En «Dónde salir», el buscador ya está delante.
const hueco = document.querySelector('[data-buscador]');
let campo = hueco && buscador(hueco);
let dialogo;
document.querySelector('[data-buscar]').addEventListener('click', (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  if (!hueco && !dialogo) {
    dialogo = document.createElement('dialog');
    dialogo.setAttribute('aria-label', 'Buscar');
    const cerrar = document.createElement('button');
    cerrar.type = 'button';
    cerrar.className = 'cerrar';
    cerrar.textContent = 'Cerrar';
    const caja = document.createElement('div');
    campo = buscador(caja);
    dialogo.append(caja, cerrar);
    dialogo.addEventListener('click', ({ target }) => {
      if (target === dialogo || target === cerrar) dialogo.close();
    });
    document.body.append(dialogo);
  }
  dialogo?.showModal();
  campo.focus();
});
/* Guía de NOTT · generada desde herramientas/guia */
