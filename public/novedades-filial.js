(() => {
  const seccion = document.getElementById('avisos-filial') || document.getElementById('noticias');
  if (!seccion || document.getElementById('novedades-filial')) return;
  const portal = 'https://viaje-filial-chanchi-estevez.vercel.app';
  const marco = document.createElement('iframe');
  marco.id = 'novedades-filial';
  marco.title = 'Novedades de la Filial Trelew';
  marco.style.cssText = 'display:block;width:100%;height:0;border:0';
  window.addEventListener('message', event => {
    if (event.origin !== portal || event.source !== marco.contentWindow) return;
    const datos = event.data;
    if (datos?.tipo === 'altura-novedades-filial' && Number.isSafeInteger(datos.altura) && datos.altura >= 0)
      marco.style.height = datos.altura + 'px';
  });
  marco.src = portal + '/novedades';
  seccion.prepend(marco);
})();
