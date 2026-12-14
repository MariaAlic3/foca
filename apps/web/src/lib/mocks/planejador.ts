import { http, HttpResponse, type HttpHandler } from 'msw';
import { z } from 'zod';
import type { Proposta } from '@/features/planner/types/planejador';
import { FUSO_DO_USUARIO, diaNoFuso } from '@/lib/datas/datas';
import { idDaPessoaNaSessao } from './auth';

/**
 * Mock das rotas do Planejador (HOM-06 e HOM-07), no contrato de specs/HOM-08-aba-planejar.md (seção 1).
 * Guarda runs e propostas na memória do módulo (somem ao recarregar a página); não mexe nas tarefas do mock.
 *
 * Gatilhos pela mensagem, para exercitar os estados da tela:
 *  - "limite": 429 DAILY_LIMIT_REACHED; "fora": 503 AI_UNAVAILABLE;
 *  - "erro": status tool_errors, sem proposta;
 *  - "como estou" ou "foco": resposta sem proposta (completed);
 *  - qualquer outra: awaiting_confirmation com uma tarefa nova e um reagendamento.
 */
const BASE = '*/api/v1';

const corpoSchema = z.object({ mensagem: z.string().trim().min(1).max(2000) });

interface RunDoMock {
  id: string;
  ferramentas: { tool: string; iteracao: number; ok: boolean; duracaoMs: number }[];
}

const runs = new Map<string, RunDoMock>();
const propostas = new Map<string, Proposta>();

/** Limpa o que o mock guardou. Para os testes. */
export function limparPlanejadorDoMock(): void {
  runs.clear();
  propostas.clear();
}

function erro(status: number, code: string, message: string) {
  return HttpResponse.json({ error: { code, message } }, { status });
}

const semSessao = () => erro(401, 'UNAUTHORIZED', 'Sua sessão expirou. Entre de novo.');

function diaDaquiA(dias: number): string {
  return diaNoFuso(new Date(Date.now() + dias * 86_400_000), FUSO_DO_USUARIO);
}

function propostaDeExemplo(id: string): Proposta {
  return {
    id,
    explicacao:
      'Você tem pouco tempo livre até a prova, então distribuí a revisão em dois dias curtos e movi uma tarefa para liberar a quinta.',
    itens: [
      {
        acao: 'criar',
        titulo: 'Revisar normalização',
        materia: 'Banco de dados',
        dataPlanejada: diaDaquiA(1),
        duracaoMin: 60,
      },
      {
        acao: 'reagendar',
        tarefaId: 'tarefa-exemplo',
        titulo: 'Lista de exercícios',
        dataPlanejada: diaDaquiA(2),
        duracaoMin: 45,
        dataAnterior: new Date().toISOString(),
      },
    ],
    status: 'pendente',
  };
}

export const handlersDoPlanejador: HttpHandler[] = [
  http.post(`${BASE}/agent/planejador/runs`, async ({ request }) => {
    if (!idDaPessoaNaSessao()) return semSessao();

    const corpo = corpoSchema.safeParse(await request.json().catch(() => undefined));
    if (!corpo.success) return erro(400, 'VALIDATION_ERROR', 'Dados inválidos: mensagem.');

    const mensagem = corpo.data.mensagem.toLowerCase();
    if (mensagem.includes('limite')) {
      return erro(
        429,
        'DAILY_LIMIT_REACHED',
        'Você atingiu o limite diário de execuções do Planejador. Ele reinicia às 00:00 (horário de Brasília).',
      );
    }
    if (mensagem.includes('fora')) {
      return erro(503, 'AI_UNAVAILABLE', 'A IA está indisponível no momento. Tente novamente em instantes.');
    }

    const runId = `run-${String(Date.now())}-${String(runs.size)}`;
    const ferramenta = (tool: string, iteracao: number) => ({ tool, iteracao, ok: true, duracaoMs: 120 });

    if (mensagem.includes('erro')) {
      runs.set(runId, { id: runId, ferramentas: [{ ...ferramenta('listar_tarefas', 1), ok: false }] });
      return HttpResponse.json({
        runId,
        status: 'tool_errors',
        mensagem: 'Não consegui consultar seus dados agora. Tente de novo em instantes.',
        iteracoes: 3,
      });
    }

    if (mensagem.includes('como estou') || mensagem.includes('foco')) {
      runs.set(runId, { id: runId, ferramentas: [ferramenta('consultar_foco', 1)] });
      return HttpResponse.json({
        runId,
        status: 'completed',
        mensagem: 'Nos últimos 7 dias você focou 3 h 20 min, em 5 sessões e com 2 distrações. Bom ritmo!',
        iteracoes: 2,
      });
    }

    const proposta = propostaDeExemplo(`proposta-${runId}`);
    propostas.set(proposta.id, proposta);
    runs.set(runId, {
      id: runId,
      ferramentas: [ferramenta('listar_tarefas', 1), ferramenta('consultar_foco', 1), ferramenta('propor_plano', 2)],
    });
    return HttpResponse.json({
      runId,
      status: 'awaiting_confirmation',
      mensagem: 'Montei uma proposta. Confira e confirme se estiver bom.',
      proposta,
      iteracoes: 3,
    });
  }),

  http.get(`${BASE}/agent/runs/:id`, ({ params }) => {
    if (!idDaPessoaNaSessao()) return semSessao();
    const run = runs.get(String(params.id));
    return run ? HttpResponse.json(run) : erro(404, 'NOT_FOUND', 'Execução não encontrada.');
  }),

  http.post(`${BASE}/agent/proposals/:id/confirm`, ({ params }) => {
    if (!idDaPessoaNaSessao()) return semSessao();
    const proposta = propostas.get(String(params.id));
    if (!proposta) return erro(404, 'NOT_FOUND', 'Proposta não encontrada.');
    if (proposta.status !== 'pendente') return erro(409, 'CONFLICT', 'Esta proposta já foi decidida.');
    propostas.set(proposta.id, { ...proposta, status: 'aplicada' });
    return HttpResponse.json({
      id: proposta.id,
      status: 'aplicada',
      criadas: proposta.itens.filter((i) => i.acao === 'criar').length,
      reagendadas: proposta.itens.filter((i) => i.acao === 'reagendar').length,
    });
  }),

  http.post(`${BASE}/agent/proposals/:id/reject`, ({ params }) => {
    if (!idDaPessoaNaSessao()) return semSessao();
    const proposta = propostas.get(String(params.id));
    if (!proposta) return erro(404, 'NOT_FOUND', 'Proposta não encontrada.');
    if (proposta.status !== 'pendente') return erro(409, 'CONFLICT', 'Esta proposta já foi decidida.');
    propostas.set(proposta.id, { ...proposta, status: 'rejeitada' });
    return HttpResponse.json({ id: proposta.id, status: 'rejeitada' });
  }),
];
