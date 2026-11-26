export const estadisticas = 'https://www.racingclub.com.ar/futbol/primer-equipo/estadisticas/';
export const noticias = 'https://www.racingclub.com.ar/club/noticias/';
export type RacingFeed = {
  tablas: {titulo: string; filas: string[][]}[];
  notas: {titulo: string; href: string}[];
  consultado: string;
};
