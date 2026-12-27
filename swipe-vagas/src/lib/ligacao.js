// Os mesmos estados de ligação, com as mesmas palavras em todo o site.
export const LIGACAO = {
  sincronizado: { classe: 'sincronizado', curto: 'Sincronizado', longo: 'Tudo guardado. Vês o mesmo em qualquer dispositivo.' },
  offline: { classe: 'offline', curto: 'Sem ligação', longo: 'Sem ligação. O que fizeres fica neste dispositivo e segue quando a rede voltar.' },
  'por enviar': { classe: 'offline', curto: 'Por enviar', longo: 'Guardado neste dispositivo. O servidor ainda não confirmou as últimas alterações; o site continua a tentar.' },
  'sem entrada': { classe: 'offline', curto: 'Sem entrada', longo: 'Não consegui entrar na conta. O que fizeres fica neste dispositivo e segue quando a entrada resultar. Se isto não passar, fala com o Francisco.' },
  'a ligar': { classe: 'a-ligar', curto: 'A ligar', longo: 'A ligar ao servidor.' },
}
export const ligacaoDe = (estado) => LIGACAO[estado] || LIGACAO['a ligar']
