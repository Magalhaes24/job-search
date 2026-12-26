// Os mesmos estados de ligação, com as mesmas palavras em todo o site.
export const LIGACAO = {
  sincronizado: { curto: 'Sincronizado', longo: 'Tudo guardado. Vês o mesmo em qualquer dispositivo.' },
  offline: { curto: 'Sem ligação', longo: 'Sem ligação. O que fizeres fica neste dispositivo e segue quando a rede voltar.' },
  'por enviar': { curto: 'Por enviar', longo: 'Guardado neste dispositivo. O servidor ainda não confirmou as últimas alterações; o site continua a tentar.' },
  'a ligar': { curto: 'A ligar', longo: 'A ligar ao servidor.' },
}
export const ligacaoDe = (estado) => LIGACAO[estado] || LIGACAO['a ligar']
