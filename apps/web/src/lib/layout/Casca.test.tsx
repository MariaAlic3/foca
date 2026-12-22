import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContextoAcaoSair } from '@/features/auth/hooks/useAcaoSair';
import { useTravaDeSaida } from '@/lib/saida/travaDeSaida';
import { Casca } from './Casca';

afterEach(() => {
  vi.restoreAllMocks();
});

function TelaComTrava({ ativa }: { ativa: boolean }) {
  useTravaDeSaida(ativa);
  return <p>Tela com gravação</p>;
}

function renderizar(ativa: boolean) {
  const sair = vi.fn();
  render(
    <ContextoAcaoSair.Provider value={sair}>
      <Casca telas={{ Tarefas: <TelaComTrava ativa={ativa} /> }} />
    </ContextoAcaoSair.Provider>,
  );
  return sair;
}

describe('MGR-12: botão Sair com gravação não enviada', () => {
  it('MGR-12: com trava ativa, Sair pergunta e, se a pessoa recusar, continua logada', async () => {
    const perguntar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const sair = renderizar(true);

    await userEvent.setup().click(screen.getByRole('button', { name: 'Sair' }));

    expect(perguntar).toHaveBeenCalledOnce();
    expect(sair).not.toHaveBeenCalled();
  });

  it('MGR-12: com trava ativa, confirmar a pergunta sai', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const sair = renderizar(true);

    await userEvent.setup().click(screen.getByRole('button', { name: 'Sair' }));

    expect(sair).toHaveBeenCalledOnce();
  });

  it('MGR-12: sem trava, Sair sai direto, sem pergunta', async () => {
    const perguntar = vi.spyOn(window, 'confirm');
    const sair = renderizar(false);

    await userEvent.setup().click(screen.getByRole('button', { name: 'Sair' }));

    expect(perguntar).not.toHaveBeenCalled();
    expect(sair).toHaveBeenCalledOnce();
  });
});
