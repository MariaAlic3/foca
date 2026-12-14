import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MENSAGEM_GENERICA } from '@/lib/api/cliente';
import { criarSessaoNoMock, handlersDeAuth } from '@/lib/mocks/auth';
import { handlersDeMateriais, salvarMateriaisDoMock } from '@/lib/mocks/materiais';
import { instalarFetchDoMock } from '@/test/fetchDoMock';
import { chaveDoAvisoDeEnvio } from '../hooks/useAvisoDeEnvio';
import type { Material, Resumo } from '../types/material';
import { AVISO_AINDA_GERANDO, AVISO_RESUMO_SALVO } from './ItemDeMaterial';
import { TelaDeMateriais } from './TelaDeMateriais';

let mock: ReturnType<typeof instalarFetchDoMock>;
let idPessoa: string;

beforeEach(() => {
  mock = instalarFetchDoMock([...handlersDeAuth, ...handlersDeMateriais]);
  idPessoa = criarSessaoNoMock('ana@exemplo.com');
  // O aviso de privacidade (MAT-09) já foi confirmado: estes testes são da lista e do resumo.
  localStorage.setItem(chaveDoAvisoDeEnvio(idPessoa), '1');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});

function renderizar() {
  const cliente = new QueryClient();
  return render(
    <QueryClientProvider client={cliente}>
      <TelaDeMateriais />
    </QueryClientProvider>,
  );
}

function material(parcial: Partial<Material> = {}): Material {
  return {
    id: 'material-1',
    tipo: 'texto',
    titulo: 'Normalização',
    subjectId: null,
    criadoEm: '2026-12-10T15:00:00.000Z',
    ...parcial,
  };
}

function resumo(parcial: Partial<Resumo> = {}): Resumo {
  return {
    id: 'resumo-1',
    materialId: 'material-1',
    titulo: 'Resumo de normalização',
    resumo: 'A normalização reduz a redundância.',
    pontosChave: ['1FN: valores atômicos', '2FN: sem dependência parcial', '3FN: sem dependência transitiva'],
    perguntasRevisao: ['O que é a 1FN?', 'Para que serve a 3FN?'],
    criadoEm: '2026-12-11T12:00:00.000Z',
    ...parcial,
  };
}

const semConteudo = ({ id, materialId, titulo, criadoEm }: Resumo) => ({ id, materialId, titulo, criadoEm });

function erroDaApi(status: number, code: string, message: string) {
  return HttpResponse.json({ error: { code, message } }, { status });
}

/** Chamadas feitas ao `fetch` falso: método e caminho (sem o prefixo), na ordem. */
function chamadas(): string[] {
  return vi.mocked(fetch).mock.calls.map(([entrada, init]) => {
    const bruta = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
    const url = new URL(bruta, window.location.href);
    return `${init?.method ?? 'GET'} ${url.pathname.replace('/api/v1', '')}${url.search}`;
  });
}

/** O POST falha como falha a rede: o `fetch` rejeita, sem resposta. Os demais pedidos seguem os handlers. */
function falharPostPorRede() {
  const original = fetch;
  vi.stubGlobal(
    'fetch',
    vi.fn((entrada: RequestInfo | URL, init?: RequestInit) =>
      init?.method === 'POST' ? Promise.reject(new TypeError('Failed to fetch')) : original(entrada, init),
    ),
  );
}

/** Elemento da posição `i`, ou erro do teste (sem asserção não nula). */
function em(lista: HTMLElement[], i: number): HTMLElement {
  const elemento = lista[i];
  if (!elemento) throw new Error(`sem elemento na posição ${String(i)}`);
  return elemento;
}

const botaoDe = (nome: RegExp | string) => screen.getByRole('button', { name: nome });

describe('TelaDeMateriais: lista', () => {
  it('RSF-01: lista os materiais da pessoa, do mais recente ao mais antigo, com título, tipo e data', async () => {
    salvarMateriaisDoMock(idPessoa, {
      materiais: [
        material({ id: 'm1', titulo: 'Aula antiga', criadoEm: '2026-12-01T15:00:00.000Z' }),
        material({ id: 'm2', titulo: 'Aula nova', tipo: 'audio', criadoEm: '2026-12-10T15:00:00.000Z' }),
      ],
      resumos: [],
    });
    renderizar();

    const itens = await screen.findAllByRole('listitem');
    expect(within(em(itens, 0)).getByRole('heading', { name: 'Aula nova' })).toBeInTheDocument();
    expect(itens[0]).toHaveTextContent('Áudio');
    expect(itens[0]).toHaveTextContent('10/12/2026 12:00');
    expect(within(em(itens, 1)).getByRole('heading', { name: 'Aula antiga' })).toBeInTheDocument();
    expect(itens[1]).toHaveTextContent('Texto');
  });

  it('RSF-01: não mostra materiais de outra pessoa', async () => {
    salvarMateriaisDoMock('outra-pessoa', { materiais: [material({ titulo: 'Material alheio' })], resumos: [] });
    salvarMateriaisDoMock(idPessoa, { materiais: [], resumos: [] });
    renderizar();

    expect(await screen.findByText('Você ainda não tem materiais.')).toBeInTheDocument();
    expect(screen.queryByText('Material alheio')).not.toBeInTheDocument();
  });

  it('RSF-02: sem resposta da API, mostra carregamento e, após 90 segundos, erro com opção de tentar de novo', async () => {
    vi.useFakeTimers();
    mock.usarHandler(http.get('*/api/v1/materials', () => new Promise<never>(() => undefined)));
    renderizar();

    expect(screen.getByRole('status')).toHaveTextContent('Carregando…');

    await act(() => vi.advanceTimersByTimeAsync(90_000));
    await act(() => vi.advanceTimersByTimeAsync(1));

    expect(screen.getByRole('alert')).toHaveTextContent('O servidor demorou para responder. Tente de novo.');
    expect(botaoDe('Tentar de novo')).toBeInTheDocument();
  });

  it('RSF-03: sem materiais, mostra uma frase curta e nenhum botão Resumir', async () => {
    salvarMateriaisDoMock(idPessoa, { materiais: [], resumos: [] });
    renderizar();

    expect(await screen.findByText('Você ainda não tem materiais.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Resumir/ })).not.toBeInTheDocument();
  });

  it('RSF-04: erro da lista mostra a mensagem da API e, ao tentar de novo, carrega a lista', async () => {
    salvarMateriaisDoMock(idPessoa, { materiais: [material()], resumos: [] });
    mock.usarHandler(
      http.get('*/api/v1/materials', () => erroDaApi(500, 'INTERNAL_ERROR', 'Não foi possível carregar os materiais.')),
    );
    const usuario = userEvent.setup();
    renderizar();

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar os materiais.');

    mock.limparHandlers();
    await usuario.click(botaoDe('Tentar de novo'));
    expect(await screen.findByRole('heading', { name: 'Normalização' })).toBeInTheDocument();
  });
});

describe('TelaDeMateriais: resumir', () => {
  it('RSF-05 e RSF-12: Resumir envia POST /summaries com materialId e o tamanho escolhido, e só aquele botão fica em "Resumindo…"', async () => {
    salvarMateriaisDoMock(idPessoa, {
      materiais: [material({ id: 'm1', titulo: 'Primeiro' }), material({ id: 'm2', titulo: 'Segundo' })],
      resumos: [],
    });
    const corpos: unknown[] = [];
    let liberar: (r: Response) => void = () => undefined;
    mock.usarHandler(
      http.post('*/api/v1/summaries', async ({ request }) => {
        corpos.push(await request.json());
        return new Promise<Response>((resolver) => {
          liberar = resolver;
        });
      }),
    );
    const usuario = userEvent.setup();
    renderizar();

    const itens = await screen.findAllByRole('listitem');
    await usuario.click(within(em(itens, 0)).getByRole('radio', { name: 'Curto' }));
    await usuario.click(within(em(itens, 0)).getByRole('button', { name: 'Resumir Primeiro' }));

    // Enquanto espera, só o botão do material pedido fica ocupado.
    expect(await within(em(itens, 0)).findByRole('button', { name: 'Resumindo Primeiro' })).toBeDisabled();
    expect(within(em(itens, 0)).getByRole('button', { name: 'Resumindo Primeiro' })).toHaveTextContent('Resumindo…');
    expect(within(em(itens, 1)).getByRole('button', { name: 'Resumir Segundo' })).toBeEnabled();

    // O corpo é exatamente o da tool gerar_resumo: materialId e tamanho (sem userId).
    expect(corpos).toEqual([{ materialId: 'm1', tamanho: 'curto' }]);

    liberar(HttpResponse.json(resumo({ materialId: 'm1' }), { status: 201 }));
    expect(await within(em(itens, 0)).findByRole('heading', { name: 'Resumo de normalização' })).toBeInTheDocument();
  });

  it('RSF-05: o tamanho padrão é Médio', async () => {
    salvarMateriaisDoMock(idPessoa, { materiais: [material()], resumos: [] });
    const corpos: unknown[] = [];
    mock.usarHandler(
      http.post('*/api/v1/summaries', async ({ request }) => {
        corpos.push(await request.json());
        return HttpResponse.json(resumo(), { status: 201 });
      }),
    );
    const usuario = userEvent.setup();
    renderizar();

    expect(await screen.findByRole('radio', { name: 'Médio' })).toBeChecked();
    await usuario.click(botaoDe('Resumir Normalização'));
    await screen.findByRole('heading', { name: 'Resumo de normalização' });
    expect(corpos).toEqual([{ materialId: 'material-1', tamanho: 'medio' }]);
  });

  it('RSF-06: mostra título, resumo, pontos-chave e perguntas, e o botão vira "Resumir de novo"', async () => {
    salvarMateriaisDoMock(idPessoa, { materiais: [material()], resumos: [] });
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(await screen.findByRole('button', { name: 'Resumir Normalização' }));

    const secao = await screen.findByRole('region', { name: /Resumo: Resumo: Normalização/ });
    expect(within(secao).getByRole('heading', { name: 'Resumo: Normalização', level: 3 })).toBeInTheDocument();
    expect(secao).toHaveTextContent('Resumo do material "Normalização".');
    const listas = within(secao).getAllByRole('list');
    expect(within(em(listas, 0)).getAllByRole('listitem')).toHaveLength(3);
    expect(within(em(listas, 1)).getAllByRole('listitem')).toHaveLength(2);
    expect(within(secao).getByRole('heading', { name: 'Pontos-chave' })).toBeInTheDocument();
    expect(within(secao).getByRole('heading', { name: 'Perguntas de revisão' })).toBeInTheDocument();
    expect(botaoDe('Resumir de novo Normalização')).toBeEnabled();
  });

  it('RSF-06: Resumir de novo gera outro resumo e mostra o novo', async () => {
    salvarMateriaisDoMock(idPessoa, { materiais: [material()], resumos: [] });
    let n = 0;
    mock.usarHandler(
      http.post('*/api/v1/summaries', () => {
        n += 1;
        return HttpResponse.json(resumo({ id: `resumo-${String(n)}`, titulo: `Resumo número ${String(n)}` }), {
          status: 201,
        });
      }),
    );
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(await screen.findByRole('button', { name: 'Resumir Normalização' }));
    await screen.findByRole('heading', { name: 'Resumo número 1' });
    await usuario.click(botaoDe('Resumir de novo Normalização'));
    expect(await screen.findByRole('heading', { name: 'Resumo número 2' })).toBeInTheDocument();
    expect(n).toBe(2);
  });

  it('RSF-11: o resumo é texto puro: HTML vindo do modelo aparece como texto e não vira elemento', async () => {
    const perigoso = '<img src=x onerror="alert(1)"><b>negrito</b>';
    salvarMateriaisDoMock(idPessoa, { materiais: [material()], resumos: [] });
    mock.usarHandler(
      http.post('*/api/v1/summaries', () =>
        HttpResponse.json(resumo({ resumo: perigoso, pontosChave: [perigoso, 'b', 'c'] }), { status: 201 }),
      ),
    );
    const usuario = userEvent.setup();
    const { container } = renderizar();

    await usuario.click(await screen.findByRole('button', { name: 'Resumir Normalização' }));
    await screen.findByRole('heading', { name: 'Resumo de normalização' });

    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('b')).toBeNull();
    expect(screen.getAllByText(perigoso, { exact: false }).length).toBeGreaterThan(0);
  });
});

describe('TelaDeMateriais: último resumo (RSF-07)', () => {
  it('RSF-07: uma única chamada GET /summaries (sem filtro) para todos os materiais, sem buscar o conteúdo antes de pedir', async () => {
    const r1 = resumo({ id: 'r1', materialId: 'm1' });
    const r2 = resumo({ id: 'r2', materialId: 'm2', titulo: 'Resumo da segunda aula' });
    salvarMateriaisDoMock(idPessoa, {
      materiais: [material({ id: 'm1', titulo: 'Primeiro' }), material({ id: 'm2', titulo: 'Segundo' })],
      resumos: [r1, r2],
    });
    renderizar();

    await screen.findAllByRole('listitem');
    const chamadasDeResumos = chamadas().filter((c) => c.includes('/summaries'));
    expect(chamadasDeResumos).toEqual(['GET /summaries']);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    // Quem já tem resumo oferece "Resumir de novo" e "Ver resumo".
    expect(botaoDe('Resumir de novo Primeiro')).toBeInTheDocument();
    expect(botaoDe('Ver resumo de Segundo')).toBeInTheDocument();
  });

  it('RSF-07: Ver resumo busca o conteúdo do resumo mais recente do material em GET /summaries/:id', async () => {
    const maisNovo = resumo({ id: 'novo', titulo: 'Resumo mais novo', criadoEm: '2026-12-12T12:00:00.000Z' });
    const maisAntigo = resumo({ id: 'antigo', titulo: 'Resumo antigo', criadoEm: '2026-12-01T12:00:00.000Z' });
    salvarMateriaisDoMock(idPessoa, { materiais: [material()], resumos: [maisNovo, maisAntigo] });
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(await screen.findByRole('button', { name: 'Ver resumo de Normalização' }));

    expect(await screen.findByRole('heading', { name: 'Resumo mais novo', level: 3 })).toBeInTheDocument();
    expect(chamadas()).toContain('GET /summaries/novo');
    expect(chamadas()).not.toContain('GET /summaries/antigo');
    expect(screen.queryByRole('button', { name: /Ver resumo/ })).not.toBeInTheDocument();
  });

  it('RSF-07: material sem resumo oferece só "Resumir"', async () => {
    salvarMateriaisDoMock(idPessoa, { materiais: [material()], resumos: [] });
    renderizar();

    expect(await screen.findByRole('button', { name: 'Resumir Normalização' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Resumir de novo|Ver resumo/ })).not.toBeInTheDocument();
  });
});

describe('TelaDeMateriais: ocultar resumo (RSF-14)', () => {
  it('RSF-14: Ocultar recolhe o resumo recém-gerado e Ver resumo abre de novo, sem POST nem GET de conteúdo', async () => {
    salvarMateriaisDoMock(idPessoa, { materiais: [material()], resumos: [] });
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(await screen.findByRole('button', { name: 'Resumir Normalização' }));
    await screen.findByRole('heading', { name: 'Resumo: Normalização', level: 3 });

    const ocultar = botaoDe('Ocultar resumo de Normalização');
    expect(ocultar).toHaveAttribute('aria-expanded', 'true');
    expect(ocultar).toHaveAttribute('aria-controls', screen.getByRole('region').id);

    await usuario.click(ocultar);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Resumo: Normalização', level: 3 })).not.toBeInTheDocument();
    const ver = botaoDe('Ver resumo de Normalização');
    expect(ver).toHaveAttribute('aria-expanded', 'false');
    expect(ver).not.toHaveAttribute('aria-controls');

    await usuario.click(ver);
    expect(await screen.findByRole('heading', { name: 'Resumo: Normalização', level: 3 })).toBeInTheDocument();
    expect(botaoDe('Ocultar resumo de Normalização')).toHaveAttribute('aria-expanded', 'true');

    // O POST foi um só (o da geração) e nenhum conteúdo foi buscado: o resumo recém-gerado já veio completo.
    expect(chamadas().filter((c) => c === 'POST /summaries')).toHaveLength(1);
    expect(chamadas().filter((c) => /^GET \/summaries\/.+/.test(c))).toHaveLength(0);
  });

  it('RSF-14: resumo aberto por "Ver resumo" também recolhe, e abrir de novo não repete GET /summaries/:id nem chama POST', async () => {
    salvarMateriaisDoMock(idPessoa, { materiais: [material()], resumos: [resumo({ id: 'r1' })] });
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(await screen.findByRole('button', { name: 'Ver resumo de Normalização' }));
    await screen.findByRole('heading', { name: 'Resumo de normalização', level: 3 });
    expect(botaoDe('Ocultar resumo de Normalização')).toHaveAttribute('aria-expanded', 'true');

    await usuario.click(botaoDe('Ocultar resumo de Normalização'));
    expect(screen.queryByRole('heading', { name: 'Resumo de normalização', level: 3 })).not.toBeInTheDocument();
    expect(botaoDe('Ver resumo de Normalização')).toHaveAttribute('aria-expanded', 'false');

    await usuario.click(botaoDe('Ver resumo de Normalização'));
    expect(await screen.findByRole('heading', { name: 'Resumo de normalização', level: 3 })).toBeInTheDocument();

    expect(chamadas().filter((c) => c === 'GET /summaries/r1')).toHaveLength(1);
    expect(chamadas().filter((c) => c.startsWith('POST'))).toHaveLength(0);
  });

  it('RSF-14: com o resumo oculto, Resumir de novo gera outro e o mostra aberto', async () => {
    salvarMateriaisDoMock(idPessoa, { materiais: [material()], resumos: [] });
    let n = 0;
    mock.usarHandler(
      http.post('*/api/v1/summaries', () => {
        n += 1;
        return HttpResponse.json(resumo({ id: `resumo-${String(n)}`, titulo: `Resumo número ${String(n)}` }), {
          status: 201,
        });
      }),
    );
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(await screen.findByRole('button', { name: 'Resumir Normalização' }));
    await screen.findByRole('heading', { name: 'Resumo número 1' });
    await usuario.click(botaoDe('Ocultar resumo de Normalização'));
    await usuario.click(botaoDe('Resumir de novo Normalização'));

    expect(await screen.findByRole('heading', { name: 'Resumo número 2' })).toBeInTheDocument();
    expect(botaoDe('Ocultar resumo de Normalização')).toHaveAttribute('aria-expanded', 'true');
    expect(n).toBe(2);
  });
});

describe('TelaDeMateriais: erros do POST (RSF-08, RSF-09, RSF-10)', () => {
  it.each([
    ['DAILY_LIMIT_REACHED', 'Material no limite diário', /Você atingiu o limite diário de resumos\. Ele reinicia em/],
    ['RATE_LIMITED', 'Material com muitas requisições', /Muitas requisições\. Aguarde um pouco e tente de novo\./],
  ])(
    'RSF-08: 429 %s mostra a mensagem da API junto ao material e permite tentar de novo',
    async (_codigo, titulo, mensagem) => {
      salvarMateriaisDoMock(idPessoa, { materiais: [material({ titulo })], resumos: [] });
      const usuario = userEvent.setup();
      renderizar();

      await usuario.click(await screen.findByRole('button', { name: `Resumir ${titulo}` }));

      expect(await screen.findByRole('alert')).toHaveTextContent(mensagem);
      expect(botaoDe(`Resumir ${titulo}`)).toBeEnabled();
      // Sem resposta nova do servidor, não houve conferência: erro da API não é "sem resposta".
      expect(chamadas().filter((c) => c === 'GET /summaries')).toHaveLength(1);
    },
  );

  it('RSF-08 e RSF-09: o erro não apaga o resumo que já estava na tela', async () => {
    salvarMateriaisDoMock(idPessoa, { materiais: [material()], resumos: [resumo()] });
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole('button', { name: 'Ver resumo de Normalização' }));
    await screen.findByRole('heading', { name: 'Resumo de normalização' });

    mock.usarHandler(
      http.post('*/api/v1/summaries', () =>
        erroDaApi(503, 'AI_UNAVAILABLE', 'A IA está indisponível no momento. Tente novamente em instantes.'),
      ),
    );
    await usuario.click(botaoDe('Resumir de novo Normalização'));

    expect(await screen.findByRole('alert')).toHaveTextContent('A IA está indisponível no momento.');
    expect(screen.getByRole('heading', { name: 'Resumo de normalização' })).toBeInTheDocument();
  });

  it('RSF-09: 503 AI_UNAVAILABLE mostra a mensagem da API e mantém o botão ativo', async () => {
    salvarMateriaisDoMock(idPessoa, { materiais: [material({ titulo: 'Aula com IA fora do ar' })], resumos: [] });
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(await screen.findByRole('button', { name: 'Resumir Aula com IA fora do ar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A IA está indisponível no momento. Tente novamente em instantes.',
    );
    expect(botaoDe('Resumir Aula com IA fora do ar')).toBeEnabled();
  });

  it('RSF-10: erro sem mensagem utilizável mostra a mensagem genérica, sem detalhe técnico', async () => {
    salvarMateriaisDoMock(idPessoa, { materiais: [material()], resumos: [] });
    mock.usarHandler(
      http.post('*/api/v1/summaries', () => new HttpResponse('Stack trace interno: NullPointer', { status: 500 })),
    );
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(await screen.findByRole('button', { name: 'Resumir Normalização' }));

    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent(MENSAGEM_GENERICA);
    expect(alerta).not.toHaveTextContent('NullPointer');
  });
});

describe('TelaDeMateriais: POST sem resposta (RSF-13)', () => {
  /** GET /summaries responde vazio na carga e, depois, o que o teste mandar (o resumo que o servidor salvou). */
  function listaQueMuda(depois: Resumo[]) {
    let n = 0;
    return http.get('*/api/v1/summaries', () => {
      n += 1;
      return HttpResponse.json(n === 1 ? [] : depois.map(semConteudo));
    });
  }

  it('RSF-13: falha de rede no POST: confere GET /summaries, mostra o resumo salvo e avisa, sem repetir o POST', async () => {
    salvarMateriaisDoMock(idPessoa, { materiais: [material()], resumos: [] });
    const salvo = resumo({ id: 'salvo-no-servidor', titulo: 'Resumo que chegou tarde' });
    let liberarConferencia: (r: Response) => void = () => undefined;
    let n = 0;
    mock.usarHandler(
      http.get('*/api/v1/summaries', () => {
        n += 1;
        if (n === 1) return HttpResponse.json([]);
        return new Promise<Response>((resolver) => {
          liberarConferencia = resolver;
        });
      }),
      http.get('*/api/v1/summaries/salvo-no-servidor', () => HttpResponse.json(salvo)),
    );
    falharPostPorRede();
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(await screen.findByRole('button', { name: 'Resumir Normalização' }));

    // Enquanto confere, a nova tentativa não é permitida.
    await waitFor(() => {
      expect(botaoDe('Conferindo Normalização')).toBeDisabled();
    });
    expect(botaoDe('Conferindo Normalização')).toHaveTextContent('Conferindo…');

    liberarConferencia(HttpResponse.json([semConteudo(salvo)]));

    expect(await screen.findByRole('heading', { name: 'Resumo que chegou tarde', level: 3 })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(AVISO_RESUMO_SALVO);
    expect(botaoDe('Resumir de novo Normalização')).toBeEnabled();
    // POST uma vez só. GET /summaries: a carga, uma única conferência e a atualização da lista depois de salvo.
    expect(chamadas().filter((c) => c === 'POST /summaries')).toHaveLength(1);
    expect(chamadas().filter((c) => c === 'GET /summaries')).toHaveLength(3);
  });

  it('RSF-13: falha de rede e nada salvo: avisa que o resumo ainda pode estar sendo gerado e libera o botão', async () => {
    salvarMateriaisDoMock(idPessoa, { materiais: [material()], resumos: [] });
    mock.usarHandler(listaQueMuda([]));
    falharPostPorRede();
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(await screen.findByRole('button', { name: 'Resumir Normalização' }));

    expect(await screen.findByText(AVISO_AINDA_GERANDO)).toBeInTheDocument();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(botaoDe('Resumir Normalização')).toBeEnabled();
    expect(chamadas().filter((c) => c === 'POST /summaries')).toHaveLength(1);
  });

  it('RSF-13: um resumo antigo do material não conta como o resumo do pedido que falhou', async () => {
    const antigo = resumo({ id: 'antigo' });
    salvarMateriaisDoMock(idPessoa, { materiais: [material()], resumos: [antigo] });
    falharPostPorRede();
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(await screen.findByRole('button', { name: 'Resumir de novo Normalização' }));

    expect(await screen.findByText(AVISO_AINDA_GERANDO)).toBeInTheDocument();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('RSF-13: 90 segundos sem resposta do POST também confere antes de liberar o botão, sem repetir o POST', async () => {
    salvarMateriaisDoMock(idPessoa, { materiais: [material()], resumos: [] });
    const salvo = resumo({ id: 'salvo-no-servidor', titulo: 'Resumo da espera longa' });
    mock.usarHandler(
      http.post('*/api/v1/summaries', () => new Promise<never>(() => undefined)),
      listaQueMuda([salvo]),
      http.get('*/api/v1/summaries/salvo-no-servidor', () => HttpResponse.json(salvo)),
    );
    renderizar();
    const botao = await screen.findByRole('button', { name: 'Resumir Normalização' });

    vi.useFakeTimers();
    fireEvent.click(botao);
    expect(botaoDe('Resumindo Normalização')).toBeDisabled();

    await act(() => vi.advanceTimersByTimeAsync(89_000));
    expect(botaoDe('Resumindo Normalização')).toBeDisabled();
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    await act(() => vi.advanceTimersByTimeAsync(1));
    vi.useRealTimers();

    expect(await screen.findByRole('heading', { name: 'Resumo da espera longa', level: 3 })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(AVISO_RESUMO_SALVO);
    expect(chamadas().filter((c) => c === 'POST /summaries')).toHaveLength(1);
  });

  it('RSF-13: se a conferência também falhar, mantém o aviso de que pode estar sendo gerado e libera o botão', async () => {
    salvarMateriaisDoMock(idPessoa, { materiais: [material()], resumos: [] });
    let n = 0;
    mock.usarHandler(
      http.get('*/api/v1/summaries', () => {
        n += 1;
        return n === 1 ? HttpResponse.json([]) : erroDaApi(500, 'INTERNAL_ERROR', 'Falha interna.');
      }),
    );
    falharPostPorRede();
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(await screen.findByRole('button', { name: 'Resumir Normalização' }));

    expect(await screen.findByText(AVISO_AINDA_GERANDO)).toBeInTheDocument();
    expect(botaoDe('Resumir Normalização')).toBeEnabled();
    expect(chamadas().filter((c) => c === 'POST /summaries')).toHaveLength(1);
  });

  it('RSF-13: erro com resposta da API (como 503) não dispara a conferência', async () => {
    salvarMateriaisDoMock(idPessoa, { materiais: [material({ titulo: 'Aula fora do ar' })], resumos: [] });
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(await screen.findByRole('button', { name: 'Resumir Aula fora do ar' }));
    await screen.findByRole('alert');

    expect(screen.queryByText(AVISO_AINDA_GERANDO)).not.toBeInTheDocument();
    expect(chamadas().filter((c) => c === 'GET /summaries')).toHaveLength(1);
  });
});
