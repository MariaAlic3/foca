import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handlersDeAuth, resumoDaSenhaDoMock } from '@/lib/mocks/auth';
import { instalarFetchDoMock } from '@/test/fetchDoMock';
import { AVISO_DE_LINK_ENVIADO } from './FormularioDeRecuperacao';
import { AVISO_DE_LINK_VENCIDO, AVISO_DE_SENHA_ALTERADA } from './PortaoDeSessao';

beforeEach(() => {
  instalarFetchDoMock(handlersDeAuth);
});
afterEach(() => {
  // Mesma limpeza do PortaoDeSessao.test: o cliente do Better Auth solta um listener 1 s depois de desmontar.
  vi.useFakeTimers();
  cleanup();
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

async function renderizar() {
  vi.resetModules();
  const { PortaoDeSessao } = await import('./PortaoDeSessao');
  return render(
    <PortaoDeSessao>
      <p>conteúdo do app</p>
    </PortaoDeSessao>,
  );
}

/** Cria a conta direto no mock e tira a sessão, como quem já se cadastrou e saiu. */
async function criarContaSemSessao(email: string, senha: string) {
  const senhaHash = await resumoDaSenhaDoMock(senha);
  localStorage.setItem(
    'foca-mock-contas',
    JSON.stringify({ [email]: { id: 'usuario-1', email, senhaHash, name: email } }),
  );
}

describe('recuperação de senha', () => {
  it('AUT-09: o login oferece "Esqueci minha senha" e a tela pede só o e-mail', async () => {
    const usuario = userEvent.setup();
    await renderizar();

    await usuario.click(await screen.findByRole('button', { name: 'Esqueci minha senha' }));

    expect(screen.getByRole('heading', { name: 'Recuperar senha' })).toBeInTheDocument();
    expect(screen.getByLabelText('E-mail da sua conta')).toBeInTheDocument();
    expect(screen.queryByLabelText('Senha')).not.toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Voltar para o login' }));
    expect(screen.getByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
  });

  it('AUT-09: a resposta é a mesma para e-mail com conta e sem conta (não revela quem tem conta)', async () => {
    await criarContaSemSessao('ana@exemplo.com', 'senha-antiga-1');
    const usuario = userEvent.setup();
    await renderizar();
    await usuario.click(await screen.findByRole('button', { name: 'Esqueci minha senha' }));

    await usuario.type(screen.getByLabelText('E-mail da sua conta'), 'ana@exemplo.com');
    await usuario.click(screen.getByRole('button', { name: 'Enviar link' }));
    const comConta = (await screen.findByRole('status')).textContent;

    await usuario.clear(screen.getByLabelText('E-mail da sua conta'));
    await usuario.type(screen.getByLabelText('E-mail da sua conta'), 'ninguem@exemplo.com');
    await usuario.click(screen.getByRole('button', { name: 'Enviar de novo' }));

    expect(comConta).toBe(AVISO_DE_LINK_ENVIADO);
    expect(screen.getByRole('status')).toHaveTextContent(AVISO_DE_LINK_ENVIADO);
  });

  it('AUT-09: e-mail vazio ou mal formado mostra o erro no campo e não pede o link', async () => {
    const usuario = userEvent.setup();
    await renderizar();
    await usuario.click(await screen.findByRole('button', { name: 'Esqueci minha senha' }));

    await usuario.click(screen.getByRole('button', { name: 'Enviar link' }));
    expect(screen.getByLabelText('E-mail da sua conta')).toHaveAccessibleDescription('Informe o e-mail.');

    await usuario.type(screen.getByLabelText('E-mail da sua conta'), 'sem-arroba');
    await usuario.click(screen.getByRole('button', { name: 'Enviar link' }));
    expect(screen.getByLabelText('E-mail da sua conta')).toHaveAccessibleDescription('Informe um e-mail válido.');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('AUT-10: o link do e-mail abre a tela de nova senha, e o token sai do endereço', async () => {
    await criarContaSemSessao('ana@exemplo.com', 'senha-antiga-1');
    window.history.replaceState(null, '', '/?token=mock-ana%40exemplo.com');

    await renderizar();

    expect(await screen.findByRole('heading', { name: 'Nova senha' })).toBeInTheDocument();
    expect(window.location.search).toBe('');
  });

  it('AUT-10: com a nova senha, volta ao login com o aviso, a nova entra e a antiga não', async () => {
    await criarContaSemSessao('ana@exemplo.com', 'senha-antiga-1');
    window.history.replaceState(null, '', '/?token=mock-ana%40exemplo.com');
    const usuario = userEvent.setup();
    await renderizar();

    await usuario.type(await screen.findByLabelText('Nova senha'), 'senha-nova-123');
    await usuario.click(screen.getByRole('button', { name: 'Salvar nova senha' }));

    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(AVISO_DE_SENHA_ALTERADA);

    await usuario.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
    await usuario.type(screen.getByLabelText('Senha'), 'senha-antiga-1');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos.');

    await usuario.clear(screen.getByLabelText('Senha'));
    await usuario.type(screen.getByLabelText('Senha'), 'senha-nova-123');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('conteúdo do app')).toBeInTheDocument();
  });

  it('AUT-10: senha com menos de 8 caracteres é recusada na tela, antes de chamar a API', async () => {
    await criarContaSemSessao('ana@exemplo.com', 'senha-antiga-1');
    window.history.replaceState(null, '', '/?token=mock-ana%40exemplo.com');
    const usuario = userEvent.setup();
    await renderizar();

    await usuario.type(await screen.findByLabelText('Nova senha'), 'curta');
    await usuario.click(screen.getByRole('button', { name: 'Salvar nova senha' }));

    expect(screen.getByLabelText('Nova senha')).toHaveAccessibleDescription(
      'A senha precisa ter pelo menos 8 caracteres.',
    );
    expect(screen.getByRole('heading', { name: 'Nova senha' })).toBeInTheDocument();
  });

  it('AUT-11: token vencido ou já usado mostra a mensagem em português e deixa pedir outro link', async () => {
    window.history.replaceState(null, '', '/?token=token-que-nao-existe');
    const usuario = userEvent.setup();
    await renderizar();

    await usuario.type(await screen.findByLabelText('Nova senha'), 'senha-nova-123');
    await usuario.click(screen.getByRole('button', { name: 'Salvar nova senha' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Este link venceu ou já foi usado. Peça um novo.');
    await usuario.click(screen.getByRole('button', { name: 'Pedir um novo link' }));
    expect(screen.getByRole('heading', { name: 'Recuperar senha' })).toBeInTheDocument();
  });

  it('AUT-11: se a API já redirecionou com erro de link inválido, abre o pedido de novo link com o aviso', async () => {
    window.history.replaceState(null, '', '/?error=INVALID_TOKEN');

    await renderizar();

    expect(await screen.findByRole('heading', { name: 'Recuperar senha' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(AVISO_DE_LINK_VENCIDO);
    expect(window.location.search).toBe('');
  });
});
