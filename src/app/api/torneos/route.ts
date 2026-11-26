import { type NextRequest } from 'next/server';

type Liga = { id:number; name:string; season:number; round:string };
type Equipo = {name:string};
type Partido = {league:Liga; fixture:{id:number;date:string;status:{short:string}};teams:{home:Equipo;away:Equipo};goals:{home:number|null;away:number|null}};
type Posicion = {rank:number;team:Equipo;points:number;all:{played:number};goalsDiff:number;group:string};
async function consultar<T>(recurso:string, filtros:Record<string,string>,segundos:number):Promise<T[]>{
  const url=new URL(recurso,'https://v3.football.api-sports.io/');
  url.search=new URLSearchParams(filtros).toString();
  const respuesta=await fetch(url,{headers:{'x-apisports-key':process.env.FOOTBALL_API_KEY!},next:{revalidate:segundos},signal:AbortSignal.timeout(9000)});
  if(!respuesta.ok)throw Error();
  const data=await respuesta.json();
  if(Object.keys(data.errors??{}).length||!Array.isArray(data.response))throw Error();
  return data.response;
}
export async function GET(req:NextRequest){
  const equipo=process.env.RACING_FOOTBALL_TEAM_ID;
  if(!process.env.FOOTBALL_API_KEY||!equipo)return Response.json({disponible:false});
  try{
    const season=process.env.RACING_FOOTBALL_SEASON||String(new Date().getUTCFullYear());
    const propios=await consultar<Partido>('fixtures',{team:equipo,season},21600);
    const ligas=[...new Map(propios.map(p=>[p.league.id,{id:p.league.id,nombre:p.league.name}])).values()];
    const liga=Number(req.nextUrl.searchParams.get('liga')||ligas[0]?.id);
    if(!ligas.length)return Response.json({disponible:true,ligas,partidos:[],tablas:[]});
    if(!ligas.some(l=>l.id===liga))return Response.json({error:'Competencia desconocida'},{status:400});
    const filtros={league:String(liga),season};
    const [partidos,tabla]=await Promise.allSettled([
      consultar<Partido>('fixtures',filtros,60),
      consultar<{league:{standings:Posicion[][]}}>('standings',filtros,60)
    ]);
    if(partidos.status==='rejected')throw Error();
    return Response.json({disponible:true,ligas,liga,tablas:tabla.status==='fulfilled'?tabla.value.flatMap(r=>r.league.standings):[],
      partidos:partidos.value.map(p=>({id:p.fixture.id,fecha:p.fixture.date,estado:p.fixture.status.short,ronda:p.league.round,local:p.teams.home.name,visita:p.teams.away.name,golesLocal:p.goals.home,golesVisita:p.goals.away})).sort((a,b)=>a.fecha.localeCompare(b.fecha))},
      {headers:{'Cache-Control':'public, s-maxage=60'}});
  }catch{return Response.json({disponible:false},{status:503});}
}
