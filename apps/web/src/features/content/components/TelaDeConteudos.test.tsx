import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AVISO_SEM_RESPOSTA } from '@/features/planner/hooks/useConversa';
import { criarSessaoNoMock, handlersDeAuth } from '@/lib/mocks/auth';
import { handlersDeConteudos } from '@/lib/mocks/conteudos';
import { handlersDeMateriais, salvarMateriaisDoMock } from '@/lib/mocks/materiais';
import { instalarFetchDoMock } from '@/test/fetchDoMock';
import { AVISO_RESUMO_PODE_TER_SIDO_SALVO } from '../hooks/useConversaDeConteudos';
import { MENSAGEM_DE_ESPERA } from './ChatDeConteudos';
import { TelaDeConteudos } from './TelaDeConteudos';

const MATERIAIS_DE_TESTE = [
  {
    id: 'material-exemplo-1',
    tipo: 'texto' as const,
    titulo: 'Normalização',
    subjectId: null,
    criadoEm: '2026-12-10T15:00:00.000Z',
  },
];

let mock: ReturnType<typeof instalarFetchDoMock>;
let idPessoa: string;

beforeEach(() => {
  mock = instalarFetchDoMock([...handlersDeAuth, ...handlersDeConteudos, ...handlersDeMateriais]);
  idPessoa = criarSessaoNoMock('ana@exemplo.com');
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

function renderizar() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <TelaDeConteudos />
    </QueryClientProvider>,
  );
}

const campo = () => screen.getByRole('textbox', { name: 'Mensagem para o agente' });
const botaoEnviar = () => screen.getByRole('button', { name: 'Enviar' });

async function pedir(mensagem: string) {
  const usuario = userEvent.setup();
  await usuario.type(campo(), mensagem);
  await usuario.click(botaoEnviar());
  return usuario;
}

/** Chamadas ao agente feitas ao fetch falso. */
function chamadasAoAgente(): number {
  return vi.mocked(fetch).mock.calls.filter(([url]) => typeof url === 'string' && url.endsWith('/agent/conteudos/runs'))
    .length;
}

/** Só o pedido ao agente falha como falha a rede; a lista de materiais segue o mock. */
function falharAgentePorRede() {
  const original = fetch;
  const falso = vi.fn((entrada: RequestInfo | URL, init?: RequestInit) =>
    typeof entrada === 'string' && entrada.endsWith('/agent/conteudos/runs')
      ? Promise.reject(new TypeError('Failed to fetch'))
      : original(entrada, init),
  );
  vi.stubGlobal('fetch', falso);
}

const erroDaApi = (status: number, code: string, message: string) =>
  http.post('*/api/v1/agent/conteudos/runs', () => HttpResponse.json({ error: { code, message } }, { status }));

describe('aba Conteúdos: chat', () => {
  it('CON-01: mostra o campo, o botão Enviar desativado e exemplos enquanto não há conversa', () => {
    renderizar();

    expect(campo()).toBeInTheDocument();
    expect(botaoEnviar()).toBeDisabled();
    expect(screen.getByText('Resuma a minha aula mais recente.')).toBeInTheDocument();
  });

  it('CON-01: envia a mensagem, mostra na conversa e mostra a resposta do agente', async () => {
    renderizar();

    await pedir('Como funciona isso?');

    const conversa = screen.getByRole('log', { name: 'Conversa com o Agente de Conteúdos' });
    expect(within(conversa).getByText('Como funciona isso?')).toBeInTheDocument();
    expect(await within(conversa).findByText(/Posso resumir um material/)).toBeInTheDocument();
    expect(campo()).toHaveValue('');
  });

  it('CON-01: enquanto espera, mostra "Consultando seus materiais…" e desativa o campo e o botão', async () => {
    let liberar: () => void = () => undefined;
    const espera = new Promise<void>((resolver) => {
      liberar = resolver;
    });
    mock.usarHandler(
      http.post('*/api/v1/agent/conteudos/runs', async () => {
        await espera;
        return HttpResponse.json({ runId: 'r1', status: 'completed', mensagem: 'Pronto.', artifacts: [] });
      }),
    );
    renderizar();

    await pedir('Resuma a aula');

    const indicador = await screen.findByRole('status');
    expect(indicador).toHaveTextContent(MENSAGEM_DE_ESPERA);
    expect(indicador).toHaveAttribute('aria-busy', 'true');
    expect(campo()).toBeDisabled();
    expect(botaoEnviar()).toBeDisabled();

    liberar();
    expect(await screen.findByText('Pronto.')).toBeInTheDocument();
    expect(screen.queryByText(MENSAGEM_DE_ESPERA)).not.toBeInTheDocument();
    expect(campo()).toBeEnabled();
  });

  it('CON-11: 429 mostra a mensagem da API como erro e libera o campo', async () => {
    renderizar();

    await pedir('Resuma no limite');

    expect(await screen.findByRole('alert')).toHaveTextContent('Você atingiu o limite diário');
    expect(campo()).toBeEnabled();
  });

  it('CON-07: 503 mostra a mensagem da API e avisa que um resumo pode ter sido salvo', async () => {
    renderizar();

    await pedir('IA fora do ar');

    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('A IA está indisponível no momento.');
    expect(alerta).toHaveTextContent(AVISO_RESUMO_PODE_TER_SIDO_SALVO);
  });

  it('CON-07: sem resposta (servidor acordando) mostra o aviso e não reenvia sozinho', async () => {
    falharAgentePorRede();
    renderizar();

    await pedir('Resuma a aula');

    expect(await screen.findByRole('alert')).toHaveTextContent(AVISO_SEM_RESPOSTA);
    expect(chamadasAoAgente()).toBe(1);
    expect(campo()).toBeEnabled();
  });

  it('CON-08: status tool_errors aparece como aviso, não como erro', async () => {
    renderizar();

    await pedir('Dá erro');

    expect(await screen.findByText(/as ferramentas falharam/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('CON-01: mensagem acima de 2000 caracteres não é enviada', async () => {
    mock.usarHandler(erroDaApi(500, 'INTERNAL_ERROR', 'não deveria chamar'));
    renderizar();
    const usuario = userEvent.setup();

    await usuario.click(campo());
    await usuario.paste('a'.repeat(2001));

    expect(await screen.findByRole('alert')).toHaveTextContent('passa de 2000 caracteres');
    expect(botaoEnviar()).toBeDisabled();
    expect(chamadasAoAgente()).toBe(0);
  });
});

describe('aba Conteúdos: Resumir em cada material', () => {
  it('CON-14: cada material tem o botão Resumir e gera o resumo pelo mesmo POST /summaries', async () => {
    renderizar();
    const usuario = userEvent.setup();

    await usuario.click(await screen.findByRole('button', { name: 'Resumir Normalização em bancos de dados' }));

    expect(
      // O título também aparece na lista de resumos; o resumo exibido é a região com o nome do resumo.
      await screen.findByRole('region', { name: 'Resumo: Resumo: Normalização em bancos de dados' }),
    ).toBeInTheDocument();
    const posts = vi
      .mocked(fetch)
      .mock.calls.filter(
        ([url, init]) => typeof url === 'string' && url.endsWith('/summaries') && init?.method === 'POST',
      );
    expect(posts).toHaveLength(1);
  });

  it('CON-13: a aba não oferece excluir material', async () => {
    renderizar();

    await screen.findByRole('button', { name: 'Resumir Normalização em bancos de dados' });

    expect(screen.queryByRole('button', { name: /Excluir/ })).not.toBeInTheDocument();
  });

  it('CON-14: sem materiais, indica enviar na aba Materiais', async () => {
    salvarMateriaisDoMock(idPessoa, { materiais: [], resumos: [] });
    renderizar();

    expect(await screen.findByText(/Envie um na aba Materiais/)).toBeInTheDocument();
  });
});

describe('aba Conteúdos: lista de resumos', () => {
  const resumoSalvo = {
    id: 'r1',
    materialId: 'material-exemplo-1',
    titulo: 'Resumo de normalização',
    resumo: 'A normalização reduz a redundância.',
    pontosChave: ['1FN'],
    perguntasRevisao: ['O que é a 1FN?'],
    criadoEm: '2026-12-11T12:00:00.000Z',
  };

  it('CON-14: sem resumos, orienta a pedir ao agente ou resumir um material', async () => {
    renderizar();

    expect(await screen.findByText(/Nenhum resumo ainda/)).toBeInTheDocument();
  });

  it('CON-14: lista os resumos sem o conteúdo e só busca o conteúdo ao abrir, uma vez', async () => {
    salvarMateriaisDoMock(idPessoa, { materiais: MATERIAIS_DE_TESTE, resumos: [resumoSalvo] });
    renderizar();
    const usuario = userEvent.setup();

    const abrir = await screen.findByRole('button', { name: 'Ver resumo Resumo de normalização' });
    const buscasDoConteudo = () =>
      vi.mocked(fetch).mock.calls.filter(([url]) => typeof url === 'string' && url.endsWith('/summaries/r1')).length;
    expect(buscasDoConteudo()).toBe(0);
    expect(screen.queryByText('A normalização reduz a redundância.')).not.toBeInTheDocument();

    await usuario.click(abrir);
    expect(await screen.findByText('A normalização reduz a redundância.')).toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Ocultar resumo Resumo de normalização' }));
    expect(screen.queryByText('A normalização reduz a redundância.')).not.toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Ver resumo Resumo de normalização' }));
    expect(screen.getByText('A normalização reduz a redundância.')).toBeInTheDocument();
    expect(buscasDoConteudo()).toBe(1);
  });

  it('CON-01: o resumo criado no chat entra na lista de resumos, sem recarregar a página', async () => {
    renderizar();
    const usuario = userEvent.setup();
    await screen.findByText(/Nenhum resumo ainda/);

    await usuario.type(campo(), 'Resuma a aula');
    await usuario.click(botaoEnviar());

    expect(await screen.findByRole('button', { name: /^Ver resumo Resumo: / })).toBeInTheDocument();
    expect(screen.queryByText(/Nenhum resumo ainda/)).not.toBeInTheDocument();
  });
});
