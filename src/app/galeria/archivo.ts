export const secciones = ['Somos Filial', 'Nuestro padrino', 'Nuestra historia', 'La Academia', 'Videos y saludos'] as const;

function pieza(id: string, titulo: string, categoria: 0 | 1 | 2 | 3 | 4, duracion?: string) {
  const base = '/archivo-filial/' + id;
  return { id, titulo, seccion: secciones[categoria], duracion, src: base + (duracion ? '.mp4' : '.webp'), mini: base + '-mini.webp' };
}

const comunidad = [
  'La bandera de la filial', 'Los colores de Trelew', 'Encuentro en la sede', 'Antes de salir',
  'De Trelew a la cancha', 'En caravana', 'Entre banderas y humo celeste', 'La bandera en la calle',
  'El escudo en la espalda', 'Con los colores del sur', 'El barrio sale a alentar', 'Trelew de noche',
  'En la ruta', 'La previa en Avellaneda', 'A las puertas del Cilindro', 'Nuestra mesa de trabajo',
  'En la puerta de la filial', 'El grupo viajero', 'La sede se viste de Racing', 'El trapo de Trelew',
  'La banda de Trelew', 'Entre amigos', 'Fiesta celeste y blanca', 'Salón lleno',
  'Al ritmo de los bombos', 'En la popular', 'La bandera que nos acompaña', 'La previa entre amigos',
  'Desde la tribuna', 'La filial en la cancha', 'Camino al estadio', 'Un abrazo de gol',
  'Juntos en el Cilindro', 'De visita', 'Banderas del sur', 'Con el escudo de la filial',
  'Viaje compartido', 'En el micro', 'La banda en la ruta', 'Trelew presente', 'Una pasión que nos une',
].map((titulo,i) => pieza('filial-' + String(i + 1).padStart(3,'0'), titulo,
  [1, 2, 16, 19, 21, 24, 35, 36].includes(i+1) ? 2 : 0));

const seleccion = [
  comunidad[40], pieza('chanchi-001','El festejo del Chanchi',1), pieza('videos-001','Gustavo Costas',4,'0:14'),
  pieza('estadio-001','El Cilindro desde el aire',3), comunidad[0], comunidad[4],
  pieza('hinchada-001','Noche de Academia',3), pieza('chanchi-003','El Chanchi en la filial',1), comunidad[22],
  pieza('videos-002','Santi Sosa',4,'0:10'), pieza('chanchi-002','Con la camiseta de Racing',1),
  pieza('chanchi-005','Carlos Maximiliano Estévez',1), pieza('chanchi-006','Visita a Trelew',1),
  pieza('chanchi-007','Los trapos de la tribuna',3), pieza('estadio-002','La fachada del Presidente Perón',3),
  pieza('estadio-003','La torre del Cilindro',3), pieza('videos-003','El Pepo',4,'0:15'),
  pieza('hinchada-002','Fiesta en las tribunas',3), pieza('hinchada-003','La hinchada de Racing',3),
  pieza('historia-001','Postales del Cilindro',2),
  pieza('app-003','Desde la popular',3), pieza('app-004','Rumbo al estadio',3),
];

export const archivo = [...seleccion, ...comunidad.filter(x => !seleccion.includes(x))];
