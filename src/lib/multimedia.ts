function jpg(origen: HTMLImageElement | HTMLVideoElement, ancho: number, alto: number, limite: number) {
  const escala = Math.min(1, limite / Math.max(ancho, alto));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.max(1, Math.round(ancho * escala));
  lienzo.height = Math.max(1, Math.round(alto * escala));
  const ctx = lienzo.getContext('2d');
  if (!ctx) throw new Error('No se pudo preparar la imagen.');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.drawImage(origen, 0, 0, lienzo.width, lienzo.height);
  return new Promise<Blob>((resolve, reject) =>
    lienzo.toBlob(blob => blob ? resolve(blob) : reject(new Error('No se pudo convertir la imagen.')), 'image/jpeg', 0.84));
}

export async function prepararGaleria(file: File) {
  if (!file?.size || file.size > 25*1024*1024 || !['image/jpeg','image/png','image/webp','video/mp4'].includes(file.type))
    throw new Error('Elegí un JPG, PNG, WebP o MP4 de hasta 25 MB.');
  const url = URL.createObjectURL(file);
  const video = file.type === 'video/mp4' ? document.createElement('video') : null;
  try {
    if (video) {
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';
      await new Promise<void>((resolve,reject) => {
        const fallo = () => reject(new Error('No se pudo leer el MP4. Probá con un video H.264.'));
        const reloj = setTimeout(fallo, 15000);
        video.onloadeddata = () => { clearTimeout(reloj); resolve(); };
        video.onerror = () => { clearTimeout(reloj); fallo(); };
        video.src = url;
      });
      if (!video.videoWidth || !(video.duration > 0 && video.duration <= 60))
        throw new Error('El video debe durar hasta 60 segundos.');
      return {medio:file, mini:await jpg(video,video.videoWidth,video.videoHeight,480), duracion:video.duration};
    }
    const foto = new Image();
    foto.src = url;
    await foto.decode().catch(() => { throw new Error('No se pudo abrir la foto.'); });
    const {naturalWidth:w, naturalHeight:h} = foto;
    return {medio:await jpg(foto,w,h,1600), mini:await jpg(foto,w,h,480), duracion:null};
  } finally {
    if (video) {
      video.onerror = video.onloadeddata = null;
      video.removeAttribute('src');
      video.load();
    }
    URL.revokeObjectURL(url);
  }
}
