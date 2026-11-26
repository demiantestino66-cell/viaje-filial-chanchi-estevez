'use client';
import {useEffect,useState} from 'react';
import {estadisticas} from '@/lib/racing';

type Partido={id:number;fecha:string;estado:string;ronda:string;local:string;visita:string;golesLocal:number|null;golesVisita:number|null};
type Fila={rank:number;team:{name:string};points:number;all:{played:number};goalsDiff:number;group:string};
type Datos={disponible:boolean;liga:number;ligas:{id:number;nombre:string}[];partidos:Partido[];tablas:Fila[][]};
export default function Fixture(){
  const [liga,elegirLiga]=useState('');
  const [ronda,elegirRonda]=useState('');
  const [datos,guardar]=useState<Datos|null>(null);
  const [fallo,setFallo]=useState(false);
  useEffect(()=>{
    const control=new AbortController();
    let ocupado=false;
    async function leer(){
      if(document.hidden||ocupado)return;
      ocupado=true;
      try{
        const res=await fetch('/api/torneos'+(liga?'?liga='+liga:''),{signal:control.signal});
        const data=await res.json();
        if(control.signal.aborted)return;
        if(!res.ok||!data.disponible){setFallo(true);return;}
        guardar(data);setFallo(false);
      }catch{if(!control.signal.aborted)setFallo(true);}finally{ocupado=false;}
    }
    void leer();const timer=setInterval(leer,60000);
    document.addEventListener('visibilitychange',leer);
    return ()=>{clearInterval(timer);control.abort();document.removeEventListener('visibilitychange',leer);};
  },[liga]);
  const partidos=datos?.partidos??[];
  const rondas=[...new Set(partidos.map(p=>p.ronda))];
  const hoy=new Date().toISOString().slice(0,10);
  const actual=rondas.includes(ronda)?ronda:(partidos.find(p=>p.fecha.slice(0,10)>=hoy)?.ronda??rondas.at(-1));
  return <section className="club-panel"><p className="club-kicker">Primera de Racing</p><h2>Fixture por competencia</h2>
  {fallo&&<p role="status">La actualización del fixture está pendiente. <a href={estadisticas}>Consultar el calendario oficial</a></p>}
  {datos?.ligas.length?<><div className="club-form"><label>Competencia<select value={datos.liga} onChange={e=>{elegirLiga(e.target.value);elegirRonda('');guardar(null);}}>{datos.ligas.map(l=><option key={l.id} value={l.id}>{l.nombre}</option>)}</select></label>
  <label>Fecha o ronda<select value={actual??''} onChange={e=>elegirRonda(e.target.value)}>{rondas.map(r=><option key={r}>{r}</option>)}</select></label></div>
  {partidos.filter(p=>p.ronda===actual).map(p=><p key={p.id}><small>{new Date(p.fecha).toLocaleString('es-AR',{timeZone:'America/Argentina/Buenos_Aires',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})} · {p.estado}</small><br/>{p.local} {p.golesLocal??'–'} · {p.golesVisita??'–'} {p.visita}</p>)}
  {datos.tablas.map((grupo,i)=><details key={i}><summary>Posiciones · {grupo[0]?.group}</summary><div className="club-table"><table><thead><tr>{['#','Equipo','PJ','Dif','Pts'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{grupo.map(f=><tr key={f.rank}><td>{f.rank}</td><td>{f.team.name}</td><td>{f.all.played}</td><td>{f.goalsDiff}</td><td>{f.points}</td></tr>)}</tbody></table></div></details>)}</>:!fallo&&<p>{datos?'Sin competencias disponibles para la temporada.':'Consultando competencias…'}</p>}</section>;
}
