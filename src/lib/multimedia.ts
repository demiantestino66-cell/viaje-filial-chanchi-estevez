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

export function esVideo(file:File) {
  return ['video/mp4','video/quicktime','video/x-m4v'].includes(file.type) || /\.(mp4|mov|m4v)$/i.test(file.name);
}

async function convertir(file:File, informar:(s:string)=>void) {
  informar('Adaptando el video en tu dispositivo. Mantené abierta la app. La primera vez se descarga un conversor de 32 MB.');
  const datos=await file.arrayBuffer();
  const worker=new Worker('/convertir-video.js');
  try {
    return await new Promise<{medio:File;mini:Blob;duracion:number}>((resolve,reject)=>{
      const fallo=()=>reject(new Error('No pudimos convertir este video. Probá con una copia más corta o exportada en formato compatible.'));
      const reloj=setTimeout(fallo,240000);
      worker.onerror=()=>{clearTimeout(reloj);fallo();};
      worker.onmessage=({data})=>{
        clearTimeout(reloj);
        if(data?.largo)return reject(new RangeError('El video debe durar hasta 60 segundos.'));
        if(!data?.bytes?.length || !data.mini?.length || !(data.duracion>0 && data.duracion<=60))return fallo();
        if(data.bytes.length>25*1024*1024)return reject(new Error('Recortá el video a menos de 25 MB.'));
        resolve({medio:new File([data.bytes],'video.mp4',{type:'video/mp4'}),mini:new Blob([data.mini],{type:'image/jpeg'}),duracion:data.duracion});
      };
      worker.postMessage(datos,[datos]);
    });
  } finally {worker.terminate();}
}

export async function prepararGaleria(file: File, informar:(s:string)=>void) {
  if(!file?.size || file.size>25*1024*1024)throw new Error('Elegí un archivo de hasta 25 MB.');
  if(!esVideo(file))return prepararNativo(file);
  if(file.type==='video/mp4'){
    const codecs=new TextDecoder('latin1').decode(await file.arrayBuffer());
    if(!/hvc1|hev1|av01|vp09/.test(codecs)){
      try {return await prepararNativo(file);}
      catch(e){if(e instanceof RangeError)throw e;}
    }
  }
  return convertir(file,informar);
}

async function prepararNativo(file: File) {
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
        const fallo = () => reject(new Error('No se pudo decodificar el video en el navegador.'));
        const reloj = setTimeout(fallo, 7000);
        video.onloadedmetadata = () => { if(video.duration>0) video.currentTime=Math.min(0.1,video.duration/2); };
        video.onloadeddata = () => { clearTimeout(reloj); resolve(); };
        video.onerror = () => { clearTimeout(reloj); fallo(); };
        video.src = url;
      });
      if (!video.videoWidth || !Number.isFinite(video.duration) || video.duration<=0) throw new Error('Video sin imagen legible.');
      if (video.duration>60)
        throw new RangeError('El video debe durar hasta 60 segundos.');
      return {medio:file, mini:await jpg(video,video.videoWidth,video.videoHeight,480), duracion:video.duration};
    }
    const foto = new Image();
    foto.src = url;
    await foto.decode().catch(() => { throw new Error('No se pudo abrir la foto.'); });
    const {naturalWidth:w, naturalHeight:h} = foto;
    return {medio:await jpg(foto,w,h,1600), mini:await jpg(foto,w,h,480), duracion:null};
  } finally {
    if (video) {
      video.onloadedmetadata = video.onerror = video.onloadeddata = null;
      video.removeAttribute('src');
      video.load();
    }
    URL.revokeObjectURL(url);
  }
}
