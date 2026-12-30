import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const destino='public/conversor-0.12.10';
fs.mkdirSync(destino,{recursive:true});
for(const [modulo,nombre] of [['@ffmpeg/core','ffmpeg-core.js'],['@ffmpeg/core/wasm','ffmpeg-core.wasm']]){
  fs.copyFileSync(require.resolve(modulo),destino+'/'+nombre);
}
