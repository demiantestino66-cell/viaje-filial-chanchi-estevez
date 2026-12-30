export const WHATSAPP_FILIAL = '5492804588309';

const consultas = {
  alta: ['Consultar por mi alta', 'Quisiera consultar por mi solicitud de alta como socio de la filial.'],
  ficha: ['Consultar por mi ficha', 'Necesito ayuda con mi ficha de socio de la filial.'],
  acceso: ['Pedir ayuda para ingresar', 'Necesito ayuda para ingresar a la app de la filial.'],
};

export default function ConsultaFilial({ motivo }: { motivo: keyof typeof consultas }) {
  const [titulo, mensaje] = consultas[motivo];
  return (
    <div className="mt-4 border-t border-sky-300/20 pt-3 text-sm">
      <a className="inline-flex min-h-11 items-center font-semibold text-sky-200 underline"
        href={'https://wa.me/' + WHATSAPP_FILIAL + '?text=' + encodeURIComponent('¡Hola, Jony! ' + mensaje)}
        target="_blank" rel="noopener noreferrer">
        {titulo} por WhatsApp
      </a>
      {motivo === 'acceso' && <p>Jony puede orientarte. No compartas contraseñas, códigos ni enlaces de recuperación.</p>}
    </div>
  );
}
