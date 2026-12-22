import { useEffect } from 'react';

/**
 * Trava de saída: enquanto alguma tela tiver trabalho que se perderia (ex.: uma gravação de áudio não enviada),
 * o navegador pergunta antes de fechar ou recarregar a página e a casca pergunta antes do botão Sair (MGR-12).
 * Trocar de aba do app não precisa de trava: as telas ficam montadas.
 */

const travas = new Set<symbol>();

function aoFecharAPagina(evento: BeforeUnloadEvent) {
  evento.preventDefault();
  // Navegadores antigos só mostram a pergunta se o valor for atribuído; os atuais bastam com o preventDefault.
  // eslint-disable-next-line @typescript-eslint/no-deprecated
  evento.returnValue = '';
}

export function haTravaDeSaida(): boolean {
  return travas.size > 0;
}

/** Sem trava ativa, segue direto; com trava, só segue se a pessoa confirmar. */
export function confirmarSaida(mensagem: string): boolean {
  return !haTravaDeSaida() || window.confirm(mensagem);
}

export function useTravaDeSaida(ativa: boolean) {
  useEffect(() => {
    if (!ativa) return;
    const id = Symbol('trava-de-saida');
    travas.add(id);
    if (travas.size === 1) window.addEventListener('beforeunload', aoFecharAPagina);
    return () => {
      travas.delete(id);
      if (travas.size === 0) window.removeEventListener('beforeunload', aoFecharAPagina);
    };
  }, [ativa]);
}
