// La navegación y la venta siguen siendo enlaces nativos sin JavaScript.
const compartir = document.getElementById('compartir');
if (compartir && (navigator.share || navigator.clipboard)) {
  compartir.hidden = false;
  compartir.addEventListener('click', async () => {
    const url = document.querySelector('link[rel="canonical"]').href;
    try {
      if (navigator.share) await navigator.share({ title: document.title, url });
      else {
        await navigator.clipboard.writeText(url);
        compartir.querySelector('span').textContent = 'Enlace copiado';
      }
    } catch (error) {
      if (error.name !== 'AbortError') window.prompt('Copia el enlace', url);
    }
  });
}

// Estadísticas voluntarias de esta pestaña. Sin SDK, cookies, perfiles ni identificador de visitante.
function estadisticas() {
  const panel = document.createElement('details');
  panel.className = 'estadisticas';
  panel.innerHTML =
    '<summary>Estadísticas</summary><p>Si lo permites, NOTT contará las visitas a la guía y los clics en entradas con PostHog (UE). Solo enviamos la página y la acción. Puedes cambiar de opinión en cualquier momento.</p><label><input type="checkbox"> Permitir estadísticas en esta pestaña</label>';
  document.querySelector('footer').after(panel);
  const control = panel.querySelector('input');
  const preferencia = 'nott.guia.estadisticas';
  try {
    control.checked = sessionStorage.getItem(preferencia) === 'si';
  } catch {
    /* El navegador puede impedir guardar la elección. */
  }

  function contar(event) {
    if (!control.checked || location.origin !== 'https://nott.es' || !crypto.randomUUID) return;
    const ruta = new URL(document.querySelector('link[rel="canonical"]').href).pathname;
    const properties = {
      distinct_id: crypto.randomUUID(),
      $process_person_profile: false,
      $geoip_disable: true,
      $ip: null,
      ruta,
    };
    void fetch('https://eu.i.posthog.com/i/v0/e/', {
      method: 'POST',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true,
      body: JSON.stringify({
        api_key: 'phc_pgYHFmvddnstKCU6P9ekpHuKm75DhNqE3eoCn7d7SEA9',
        event,
        properties,
      }),
    }).catch(() => {});
  }

  control.addEventListener('change', () => {
    try {
      if (control.checked) sessionStorage.setItem(preferencia, 'si');
      else sessionStorage.removeItem(preferencia);
    } catch {
      /* La elección solo se conserva en esta página. */
    }
    if (control.checked) contar('guia_vista');
  });
  document
    .querySelector('[data-accion="entradas"]')
    ?.addEventListener('click', () => contar('guia_entradas'));
  contar('guia_vista');
}
estadisticas();
