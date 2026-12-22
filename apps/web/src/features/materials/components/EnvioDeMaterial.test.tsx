import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render as renderizarBruto, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { instalarGravador } from '@/test/gravador';
import { chaveDoAvisoDeEnvio } from '../hooks/useAvisoDeEnvio';
import { EnvioDeMaterial } from './EnvioDeMaterial';

let restaurarGravador: (() => void) | undefined;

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

describe('gravador depois do aviso', () => {
  afterEach(() => {
    restaurarGravador?.();
    restaurarGravador = undefined;
  });

  it('MGR-10: antes da confirmação do aviso, o gravador não aparece e o microfone não é pedido', () => {
    const { getUserMedia, restaurar } = instalarGravador();
    restaurarGravador = restaurar;

    render(<EnvioDeMaterial idPessoa="u1" />);

    expect(screen.queryByRole('button', { name: 'Gravar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Gravar um áudio' })).not.toBeInTheDocument();
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('MGR-10: depois de confirmar o aviso, o gravador aparece, mas o microfone só é pedido ao tocar em Gravar', async () => {
    const { getUserMedia, restaurar } = instalarGravador();
    restaurarGravador = restaurar;
    render(<EnvioDeMaterial idPessoa="u1" />);

    const usuario = userEvent.setup();
    await usuario.click(screen.getByRole('button', { name: 'Entendi, quero enviar' }));

    expect(screen.getByRole('button', { name: 'Gravar' })).toBeInTheDocument();
    expect(getUserMedia).not.toHaveBeenCalled();
    await usuario.click(screen.getByRole('button', { name: 'Gravar' }));
    expect(getUserMedia).toHaveBeenCalledOnce();
  });
});
