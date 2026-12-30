/* global importScripts, createFFmpegCore */
self.onmessage = async ({data}) => {
  try {
    const base = self.location.origin + '/conversor-0.12.10/';
    importScripts(base+'ffmpeg-core.js');
    const ff = await createFFmpegCore({
      mainScriptUrlOrBlob:base+'ffmpeg-core.js#'+btoa(JSON.stringify({wasmURL:base+'ffmpeg-core.wasm'})),
    });
    ff.FS.writeFile('entrada',new Uint8Array(data));
    ff.ffprobe('-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1','-o','duracion','entrada');
    const duracion=Number(ff.FS.readFile('duracion',{encoding:'utf8'}).trim());
    if (duracion>60){self.postMessage({largo:true});return;}
    if (!(duracion>0)) throw Error();
    ff.reset();
    const salida = ff.exec('-i','entrada','-map','0:v:0','-map','0:a:0?', '-t','60',
      '-vf',"scale='min(960,iw)':'min(960,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,fps=24",
      '-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p','-crf','25','-maxrate','2400k','-bufsize','3000k',
      '-c:a','aac','-b:a','96k','-movflags','+faststart','salida.mp4');
    if(salida!==0)throw Error();
    const bytes=ff.FS.readFile('salida.mp4');
    ff.reset();
    if(ff.exec('-i','salida.mp4','-frames:v','1','-vf','scale=480:480:force_original_aspect_ratio=decrease','mini.jpg')!==0)throw Error();
    const mini=ff.FS.readFile('mini.jpg');
    self.postMessage({bytes,mini,duracion},[bytes.buffer,mini.buffer]);
  } catch {
    self.postMessage(null);
  }
};
