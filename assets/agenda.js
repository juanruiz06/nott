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

function porDias(agenda, dias) {
  const secciones = [...agenda.querySelectorAll('.dia')];
  const filtros = [...agenda.querySelectorAll('[data-filtro]')];
  const nada = agenda.querySelector('.nada');
  let elegido = secciones[0].dataset.dia;
  let filtro = '';
  const pasa = (cita) =>
    !filtro || (filtro === 'gratis' ? 'gratis' in cita.dataset : cita.dataset.plan === filtro);
  const botones = secciones.map((s) => {
    const b = document.createElement('button');
    const fecha = new Date(s.dataset.dia);
    const nombre = fecha.toLocaleDateString('es', { weekday: 'short', timeZone: 'UTC' });
    const numero = document.createElement('b');
    numero.textContent = fecha.getUTCDate();
    b.type = 'button';
    b.append(cercanos[s.dataset.dia] === 'Hoy' ? 'Hoy' : nombre, numero);
    b.setAttribute('aria-label', s.querySelector('h3').textContent);
    b.addEventListener('click', () => {
      elegido = s.dataset.dia;
      pintar();
    });
    dias.append(b);
    return b;
  });
  for (const b of filtros)
    b.addEventListener('click', () => {
      filtro = b.dataset.filtro;
      // Si ese día no tiene, se salta al primero que tenga.
      const tiene = (s) => [...s.querySelectorAll('.cita')].some(pasa);
      const actual = secciones.find((s) => s.dataset.dia === elegido);
      if (!tiene(actual)) elegido = (secciones.find(tiene) ?? actual).dataset.dia;
      pintar();
    });
  function pintar() {
    let quedan = 0;
    secciones.forEach((s, i) => {
      const activa = s.dataset.dia === elegido;
      s.hidden = !activa;
      botones[i].setAttribute('aria-pressed', activa);
      for (const cita of s.querySelectorAll('.cita')) {
        cita.hidden = !pasa(cita);
        if (activa && !cita.hidden) quedan++;
      }
      if (!activa) return;
      // Se mueve la tira y no la página.
      const [caja, boton] = [dias.getBoundingClientRect(), botones[i].getBoundingClientRect()];
      if (boton.left < caja.left || boton.right > caja.right)
        dias.scrollLeft += boton.left - caja.left - 20;
    });
    for (const b of filtros) b.setAttribute('aria-pressed', b.dataset.filtro === filtro);
    nada.hidden = quedan > 0;
  }
  // Un enlace a un día concreto abre ese día.
  const pedido = location.hash.replace('#d-', '');
  if (secciones.some((s) => s.dataset.dia === pedido)) elegido = pedido;
  dias.hidden = false;
  if (filtros.length) filtros[0].parentElement.hidden = false;
  pintar();
}
for (const dias of document.querySelectorAll('.dias')) porDias(dias.parentElement, dias);

function porMeses(grupo) {
  const secciones = [...grupo.parentElement.querySelectorAll('.dia')];
  const meses = [...new Set(secciones.map((s) => s.dataset.dia.slice(0, 7)))];
  if (meses.length < 2) return;
  const pedido = location.hash.replace('#d-', '').slice(0, 7);
  const botones = meses.map((mes) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = new Date(mes).toLocaleDateString('es', { month: 'long', timeZone: 'UTC' });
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
function portada(form) {
  const campo = form.querySelector('input');
  const lista = form.querySelector('ul');
  const atajos = document.getElementById('atajos');
  const cerca = document.getElementById('cerca');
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
    () => void buscar().catch(() => aviso('No se ha podido buscar. Elige tu ciudad en la lista.')),
  );
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    lista.querySelector('a')?.click();
  });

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
  if (!navigator.geolocation) cerca.remove();

  for (const a of document.querySelectorAll('[data-ciudad]'))
    a.addEventListener('click', () => recordar(a.dataset.ciudad));
  try {
    const mia = document.querySelector(
      `[data-ciudad="${CSS.escape(localStorage.getItem(CLAVE) ?? '')}"]`,
    );
    if (mia) {
      const a = document.createElement('a');
      a.href = mia.href;
      a.textContent = mia.firstChild.textContent.trim();
      atajos.append(a);
    }
  } catch {
    /* Sin acceso a lo guardado, se elige ciudad cada vez. */
  }
  form.hidden = false;
  atajos.hidden = false;
}
const form = document.querySelector('.buscar');
if (form) portada(form);
/* Guía de NOTT · generada desde herramientas/guia */
