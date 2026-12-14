import { http, HttpResponse, type HttpHandler } from 'msw';
import { z } from 'zod';
import type { Artifact } from '@/features/content/types/conteudos';
import { idDaPessoaNaSessao } from './auth';
import { lerMateriaisDoMock, resumoDe, salvarMateriaisDoMock } from './materiais';

/**
 * Mock de `POST /agent/conteudos/runs` (docs/agentes/conteudos.md). Gatilhos pela mensagem:
 *  - "limite": 429 DAILY_LIMIT_REACHED; "fora": 503 AI_UNAVAILABLE; "erro": status tool_errors, sem artifacts;
 *  - "áudio" ou "audio": cria um resumo do material mais recente e um áudio dele;
 *  - "resum": cria só o resumo (e o guarda na lista de resumos do mock);
 *  - qualquer outra: resposta em texto, sem artifacts.
 * O resumo vai para o mesmo armazenamento do mock de materiais, então aparece na aba Materiais e na lista de resumos.
 */
const BASE = '*/api/v1';

const corpoSchema = z.object({ mensagem: z.string().trim().min(1).max(2000) });

function erro(status: number, code: string, message: string) {
  return HttpResponse.json({ error: { code, message } }, { status });
}

export const handlersDeConteudos: HttpHandler[] = [
  http.post(`${BASE}/agent/conteudos/runs`, async ({ request }) => {
    const idPessoa = idDaPessoaNaSessao();
    if (!idPessoa) return erro(401, 'UNAUTHORIZED', 'Sua sessão expirou. Entre de novo.');

    const corpo = corpoSchema.safeParse(await request.json().catch(() => undefined));
    if (!corpo.success) return erro(400, 'VALIDATION_ERROR', 'Dados inválidos: mensagem.');

    const mensagem = corpo.data.mensagem.toLowerCase();
    if (mensagem.includes('limite')) {
      return erro(
        429,
        'DAILY_LIMIT_REACHED',
        'Você atingiu o limite diário de execuções do Agente de Conteúdos. Ele reinicia às 00:00 (horário de Brasília).',
      );
    }
    if (mensagem.includes('fora')) {
      return erro(503, 'AI_UNAVAILABLE', 'A IA está indisponível no momento. Tente novamente em instantes.');
    }

    const runId = `run-conteudos-${String(Date.now())}`;
    if (mensagem.includes('erro')) {
      return HttpResponse.json({
        runId,
        status: 'tool_errors',
        mensagem: 'Não consegui concluir o pedido: as ferramentas falharam três vezes seguidas.',
        artifacts: [],
        iteracoes: 3,
      });
    }

    const querAudio = mensagem.includes('áudio') || mensagem.includes('audio');
    if (!querAudio && !mensagem.includes('resum')) {
      return HttpResponse.json({
        runId,
        status: 'completed',
        mensagem: 'Posso resumir um material ou preparar um áudio. Diga qual material você quer.',
        artifacts: [],
        iteracoes: 1,
      });
    }

    const dados = lerMateriaisDoMock(idPessoa);
    const material = [...dados.materiais].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))[0];
    if (!material) {
      return HttpResponse.json({
        runId,
        status: 'completed',
        mensagem: 'Você ainda não tem materiais. Envie um na aba Materiais e peça de novo.',
        artifacts: [],
        iteracoes: 1,
      });
    }

    const resumo = resumoDe(material, 'medio', new Date(), `resumo-${String(Date.now())}`);
    salvarMateriaisDoMock(idPessoa, { ...dados, resumos: [resumo, ...dados.resumos] });
    const artifacts: Artifact[] = [{ tipo: 'resumo', ...resumo }];
    if (querAudio) {
      artifacts.push({
        tipo: 'audio',
        id: `audio-${String(Date.now())}`,
        origemTipo: 'resumo',
        estilo: 'calmo',
        textoFinal: `${resumo.titulo}. ${resumo.resumo}`,
        caracteres: resumo.resumo.length,
      });
    }
    return HttpResponse.json({
      runId,
      status: 'completed',
      mensagem: querAudio
        ? `Resumi "${material.titulo}" e preparei o áudio.`
        : `Resumi "${material.titulo}". O resumo está abaixo.`,
      artifacts,
      iteracoes: 2,
    });
  }),
];
