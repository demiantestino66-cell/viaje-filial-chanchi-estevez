import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import s from './institucion.module.css';

export const metadata: Metadata = {
  title: 'La filial | Racing Club Trelew · Chanchi Estévez',
  description: 'Nuestra historia en el Valle del Chubut, el padrinazgo del Chanchi Estévez y los símbolos de Racing Club.',
};

const hitos = [
  ['2016', 'El primer equipo', 'Armamos un equipo para representar a la filial en las ligas y torneos de la zona.'],
  ['2018 y 2019', 'Una oportunidad en el Valle', 'Junto con el Departamento de Captación de Racing organizamos pruebas de fútbol para chicos de la región.'],
  ['2019', 'La primera Copa del Valle', 'La filial reunió en un mismo torneo a filiales, peñas y agrupaciones de Trelew y Puerto Madryn.'],
  ['2020', 'Diez años juntos', 'En el décimo aniversario recordamos los viajes, las visitas de exjugadores y el trabajo solidario con merenderos de Chubut.'],
];

const escudos = [
  ['1903', 'Primer sello oficial'],
  ['1929', 'Primer escudo oficial'],
  ['1950', 'Mástil del Cilindro'],
  ['1967', 'Entrada de la final Intercontinental'],
  ['2001', 'Escudo del año del Apertura'],
  ['vigente', 'Escudo actual'],
];

export default function Filial() {
  return (
    <main className={s.pagina} id="arriba">
      <div className={s.ancho}>
        <header className={s.barra}>
          <Link href="/" prefetch={false}>← Volver a la filial</Link>
          <Link href="/galeria" prefetch={false}>Galería →</Link>
        </header>

        <div className={s.portada}>
          <div>
            <p className={s.rotulo}>Racing Club · Trelew, Chubut</p>
            <h1>Filial Trelew <span>Chanchi Estévez</span></h1>
            <p>Desde el Valle del Chubut hasta la tribuna del Cilindro, llevamos una bandera con el nombre de nuestra ciudad y el de nuestro padrino.</p>
          </div>
          <Image unoptimized loading="eager" src="/archivo-filial/filial-001.webp" width={1182} height={750}
            alt="Hinchas reunidos detrás de la bandera de la Filial Maxi Estévez de Trelew" />
        </div>

        <nav aria-label="En esta página" className={s.indice}>
          <a href="#historia">Historia</a>
          <a href="#padrino">El padrino</a>
          <a href="#identidad">Identidad</a>
        </nav>

        <section className={s.historia} id="historia">
          <div>
            <p className={s.rotulo}>01 / Nuestra historia</p>
            <h2>De Trelew al Cilindro</h2>
            <p>La filial nació cuando un grupo de hinchas de Racing en Trelew empezó a organizarse para ir a la cancha. Los viajes en micro por la Ruta Nacional 3 y las caravanas rumbo a Avellaneda nos dieron una forma de encontrarnos también en casa.</p>
            <p>En las cenas de aniversario compartimos la mesa con familias del Valle y con invitados como Pancho Maciel, Chiche Arano y Pepe Chatruc.</p>
            <figure>
              <Image unoptimized src="/archivo-filial/filial-005.webp" width={1226} height={666} alt="La filial posa con su bandera junto al micro de viaje" />
              <figcaption>La bandera de Trelew, lista para viajar.</figcaption>
            </figure>
          </div>
          <div>
            <ol className={s.linea}>
              {hitos.map(([fecha, titulo, texto]) => (
                <li key={fecha}>
                  <span>{fecha}</span>
                  <h3>{titulo}</h3>
                  <p>{texto}</p>
                </li>
              ))}
            </ol>
            <a className={s.fuente} href="https://radio3cadenapatagonia.com.ar/la-filial-racing-club-de-trelew-festeja-sus-10-anos/" target="_blank" rel="noreferrer">Crónica del aniversario en Radio 3 ↗</a>
          </div>
        </section>

        <section className={s.padrino} id="padrino">
          <div>
            <p className={s.rotulo}>02 / Nuestro padrino</p>
            <h2>Maximiliano <span>“Chanchi” Estévez</span></h2>
            <p>Carlos Maximiliano Estévez hizo gran parte de las inferiores en Racing. El 17 de febrero de 1998 debutó en Primera con Ángel Cappa como técnico.</p>
            <p>En el Apertura 2001 jugó 17 partidos y marcó 7 goles. Fue el goleador de aquel Racing campeón, que volvió a ganar el torneo local después de 35 años.</p>
            <p>En Trelew lo conocemos también de las cenas de la filial. El Chanchi viajó al sur para festejar con nosotros los aniversarios de la agrupación que lleva su nombre.</p>
            <a className={s.fuente} href="https://www.racingclub.com.ar/idolos/maximiliano-estevez/" target="_blank" rel="noreferrer">Su trayectoria en Racing Club ↗</a>
          </div>
          <figure>
            <Image unoptimized src="/archivo-filial/chanchi-001.webp" width={707} height={399} alt="El Chanchi celebra un gol con la camiseta de Racing" />
            <Image unoptimized src="/archivo-filial/chanchi-003.webp" width={1024} height={603} alt="Encuentro del Chanchi con la filial en la cena de aniversario" />
            <figcaption>En la cancha y en la mesa de la filial.</figcaption>
          </figure>
        </section>

        <section id="identidad">
          <p className={s.rotulo}>03 / Identidad institucional</p>
          <h2>La más grande del sur</h2>
          <p>Así nos presentamos en la Patagonia. En nuestra bandera, el celeste y el blanco de Racing acompañan el nombre de Trelew. En el escudo del club, esos colores tomaron distintas formas a lo largo de los años.</p>
          <h3>El escudo de Racing a través del tiempo</h3>
          <ol className={s.escudos}>
            {escudos.map(([epoca, detalle]) => (
              <li key={epoca}>
                <Image unoptimized src={'/identidad/' + epoca + '.png'} width={120} height={120} alt={detalle + ' de Racing Club'} />
                <strong>{epoca === 'vigente' ? 'Hoy' : epoca}</strong>
                {detalle}
              </li>
            ))}
          </ol>
          <a className={s.fuente} href="https://www.racingclub.com.ar/escudo" target="_blank" rel="noreferrer">Historia del escudo en Racing Club ↗</a>
        </section>
        <footer className={s.barra}>
          <Link href="/galeria" prefetch={false}>Ver fotos y videos →</Link>
          <a href="#arriba">Volver arriba ↑</a>
        </footer>
      </div>
    </main>
  );
}
