import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { confirmarSaida, haTravaDeSaida, useTravaDeSaida } from './travaDeSaida';

afterEach(() => {
  vi.restoreAllMocks();
});

function fecharAPagina() {
  const evento = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(evento);
  return evento;
}

describe('MGR-12: trava de saída', () => {
  it('MGR-12: com trava ativa, fechar ou recarregar a página pede a confirmação do navegador', () => {
    const { unmount } = renderHook(() => {
      useTravaDeSaida(true);
    });
    expect(haTravaDeSaida()).toBe(true);
    expect(fecharAPagina().defaultPrevented).toBe(true);
    unmount();
  });

  it('MGR-12: sem trava, fechar a página não pergunta nada', () => {
    renderHook(() => {
      useTravaDeSaida(false);
    });
    expect(haTravaDeSaida()).toBe(false);
    expect(fecharAPagina().defaultPrevented).toBe(false);
  });

  it('MGR-12: ao soltar a trava (desmontar ou desativar), a pergunta some', () => {
    const { rerender, unmount } = renderHook(
      ({ ativa }) => {
        useTravaDeSaida(ativa);
      },
      { initialProps: { ativa: true } },
    );
    rerender({ ativa: false });
    expect(fecharAPagina().defaultPrevented).toBe(false);
    rerender({ ativa: true });
    unmount();
    expect(haTravaDeSaida()).toBe(false);
    expect(fecharAPagina().defaultPrevented).toBe(false);
  });

  it('MGR-12: duas telas com trava só soltam a pergunta quando as duas soltam', () => {
    const primeira = renderHook(() => {
      useTravaDeSaida(true);
    });
    const segunda = renderHook(() => {
      useTravaDeSaida(true);
    });
    primeira.unmount();
    expect(fecharAPagina().defaultPrevented).toBe(true);
    segunda.unmount();
    expect(fecharAPagina().defaultPrevented).toBe(false);
  });

  it('MGR-12: confirmarSaida só pergunta com trava ativa e obedece à resposta', () => {
    const perguntar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    expect(confirmarSaida('Sair?')).toBe(true);
    expect(perguntar).not.toHaveBeenCalled();

    const { unmount } = renderHook(() => {
      useTravaDeSaida(true);
    });
    expect(confirmarSaida('Sair?')).toBe(false);
    perguntar.mockReturnValue(true);
    expect(confirmarSaida('Sair?')).toBe(true);
    expect(perguntar).toHaveBeenCalledWith('Sair?');
    unmount();
  });
});
