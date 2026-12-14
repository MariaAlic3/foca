import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render as renderizarBruto, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { chaveDoAvisoDeEnvio } from '../hooks/useAvisoDeEnvio';
import { EnvioDeMaterial } from './EnvioDeMaterial';

function render(ui: React.ReactElement) {
  return renderizarBruto(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);
}

afterEach(() => {
  localStorage.clear();
});

describe('aviso antes do primeiro envio', () => {
  it('MAT-09: antes da confirmação, mostra o aviso com Google (textos) e Groq (áudios)', () => {
    render(<EnvioDeMaterial idPessoa="u1" />);

    const aviso = screen.getByRole('region', { name: 'Antes de enviar seu material' });
    expect(aviso.textContent).toMatch(/IA do Google \(Gemini\)/);
    expect(aviso.textContent).toMatch(/áudios passam pela Groq/);
  });

  it('MAT-09: confirmar guarda no localStorage da pessoa e o aviso não volta', async () => {
    const { unmount } = render(<EnvioDeMaterial idPessoa="u1" />);

    await userEvent.setup().click(screen.getByRole('button', { name: 'Entendi, quero enviar' }));

    expect(localStorage.getItem(chaveDoAvisoDeEnvio('u1'))).toBe('1');
    expect(screen.queryByRole('region', { name: 'Antes de enviar seu material' })).not.toBeInTheDocument();

    unmount();
    render(<EnvioDeMaterial idPessoa="u1" />);
    expect(screen.queryByRole('region', { name: 'Antes de enviar seu material' })).not.toBeInTheDocument();
  });

  it('MAT-09: a confirmação de uma pessoa não vale para outra no mesmo navegador', async () => {
    const { unmount } = render(<EnvioDeMaterial idPessoa="u1" />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Entendi, quero enviar' }));
    unmount();

    render(<EnvioDeMaterial idPessoa="u2" />);
    expect(screen.getByRole('region', { name: 'Antes de enviar seu material' })).toBeInTheDocument();
  });
});
