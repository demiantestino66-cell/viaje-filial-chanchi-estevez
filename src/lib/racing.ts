export const noticias = 'https://www.racingclub.com.ar/club/noticias/';
export const primerEquipo = 'https://www.racingclub.com.ar/futbol/primer-equipo/noticias';
export const estadisticas = 'https://www.racingclub.com.ar/futbol/primer-equipo/estadisticas';

export type Noticia = { titulo: string; href: string; seccion: 'Club' | 'Primer equipo' };
export type Promedio = { torneo: string; puesto: number; jugados: number; valor: string };
export type RacingFeed = {
  notas: Noticia[];
  promedio: Promedio | null;
  consultado: string;
};
