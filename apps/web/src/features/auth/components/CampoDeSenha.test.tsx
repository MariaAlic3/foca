import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CampoDeSenha } from './CampoDeSenha';
import { FormularioDeAcesso } from './FormularioDeAcesso';

describe('mostrar e ocultar a senha', () => {
  it('AUT-08: a senha começa oculta e o botão alterna entre mostrar e ocultar, sem perder o que foi digitado', async () => {
    const usuario = userEvent.setup();
    render(<CampoDeSenha id="s" name="senha" autoComplete="current-password" />);
    const campo = screen.getByLabelText('Senha');
    await usuario.type(campo, 'minha-senha-1');
    expect(campo).toHaveAttribute('type', 'password');

    await usuario.click(screen.getByRole('button', { name: 'Mostrar senha' }));

    expect(campo).toHaveAttribute('type', 'text');
    expect(campo).toHaveValue('minha-senha-1');
    const ocultar = screen.getByRole('button', { name: 'Ocultar senha' });
    expect(ocultar).toHaveAttribute('aria-pressed', 'true');

    await usuario.click(ocultar);

    expect(campo).toHaveAttribute('type', 'password');
    expect(screen.getByRole('button', { name: 'Mostrar senha' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('AUT-08: o botão não envia o formulário e funciona no login e no cadastro', async () => {
    const aoEnviar = vi.fn();
    const usuario = userEvent.setup();
    const { rerender } = render(<FormularioDeAcesso modo="entrar" aoEnviar={aoEnviar} />);

    await usuario.click(screen.getByRole('button', { name: 'Mostrar senha' }));
    expect(screen.getByLabelText('Senha')).toHaveAttribute('type', 'text');
    expect(aoEnviar).not.toHaveBeenCalled();

    rerender(<FormularioDeAcesso key="cadastrar" modo="cadastrar" aoEnviar={aoEnviar} />);
    await usuario.click(screen.getByRole('button', { name: 'Mostrar senha' }));
    expect(screen.getByLabelText('Senha')).toHaveAttribute('type', 'text');
  });

  it('AUT-08: a mensagem de erro continua ligada ao campo com o botão ao lado', async () => {
    const usuario = userEvent.setup();
    render(<FormularioDeAcesso modo="cadastrar" aoEnviar={vi.fn()} />);

    await usuario.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(screen.getByLabelText('Senha')).toHaveAccessibleDescription('Informe a senha.');
  });
});
