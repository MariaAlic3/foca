import { useState } from 'react';

/** Uma confirmação por pessoa neste navegador. Não vai ao banco (MAT-09). */
export function chaveDoAvisoDeEnvio(idPessoa: string): string {
  return `foca-aviso-envio:${idPessoa}`;
}

function jaConfirmou(idPessoa: string): boolean {
  try {
    return localStorage.getItem(chaveDoAvisoDeEnvio(idPessoa)) === '1';
  } catch {
    // Armazenamento bloqueado: o aviso volta a aparecer, o que é o lado seguro.
    return false;
  }
}

export function useAvisoDeEnvio(idPessoa: string) {
  const [confirmado, setConfirmado] = useState(() => jaConfirmou(idPessoa));

  function confirmar() {
    try {
      localStorage.setItem(chaveDoAvisoDeEnvio(idPessoa), '1');
    } catch {
      // Sem armazenamento, vale só até recarregar a página.
    }
    setConfirmado(true);
  }

  return { confirmado, confirmar };
}
