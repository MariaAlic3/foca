import { useState } from 'react';

export interface LinkDeRedefinicao {
  /** Token do link do e-mail. */
  token?: string;
  /** O link já chegou vencido ou usado (a API redireciona com `?error=INVALID_TOKEN`). */
  invalido: boolean;
}

/** Lê o link do e-mail uma vez e tira `token` e `error` do endereço: o token não deve ficar no histórico nem em cópias da URL. */
function lerDoEndereco(): LinkDeRedefinicao {
  const params = new URLSearchParams(window.location.search);
  const token = params.get('token') ?? undefined;
  const invalido = params.get('error') === 'INVALID_TOKEN';
  if (token !== undefined || params.has('error')) {
    params.delete('token');
    params.delete('error');
    const resto = params.toString();
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${resto ? `?${resto}` : ''}${window.location.hash}`,
    );
  }
  return { ...(token ? { token } : {}), invalido };
}

export function useLinkDeRedefinicao(): LinkDeRedefinicao {
  const [link] = useState(lerDoEndereco);
  return link;
}
