import respaldo from './respaldo.json';

// Compatibilidad con instalaciones anteriores y respaldo breve si el navegador no recibe datos.
export async function GET() {
  const vigente = Date.now() - Date.parse(respaldo.consultado) < 7 * 86400000;
  return Response.json(vigente ? respaldo : {notas:[],promedio:null,tablas:[],consultado:respaldo.consultado},
    {headers:{'Cache-Control':'public, s-maxage=900'}});
}
