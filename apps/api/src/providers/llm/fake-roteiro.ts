import { diaDoProduto } from '../../lib/dia-do-produto.js';
import { step, type FakeCall, type FakeStep } from './fake.js';
import type { GenerateParams, LlmMessage } from './types.js';

/**
 * Roteiro padrão do provedor fake quando a API roda com AI_PROVIDER=fake (e2e da pilha real e desenvolvimento sem cota).
 * Sem fila de respostas para enfileirar, o fake decide cada passo olhando a conversa, sem rede e sem sortear nada:
 *
 *  - pedido fora dos estudos (piada, receita...): recusa, sem tools (AGE-06);
 *  - pergunta sobre rendimento ("como estou", "foco"): consultar_foco e depois um texto (AGE-10);
 *  - pedido de plano ("monte", "plano", "prova"...): listar_tarefas e depois propor_plano, com uma tarefa nova
 *    amanhã e, se a pessoa já tem tarefa não concluída, o reagendamento da primeira para depois de amanhã (AGE-02, AGE-03);
 *  - qualquer outro pedido ("o que tenho para estudar?"): listar_tarefas e depois um texto, sem proposta (AGE-01).
 *
 * Só atende o Planejador (quem declara a tool `propor_plano`). Os outros agentes recebem uma resposta de texto fixa.
 * Não serve para testar o modelo de verdade: para isso há os evals (docs/agentes/evals.md).
 */

const FORA_DOS_ESTUDOS = /piada|receita|futebol|filme|previs[aã]o do tempo|hor[oó]scopo/i;
const RENDIMENTO = /como estou|rendimento|desempenho|\bfoco\b|focad/i;
const PEDIDO_DE_PLANO = /plano|monte|montar|prova|encaix|reagend|organiz/i;

export const TEXTO_DE_RECUSA = 'Só posso ajudar com a organização dos seus estudos (tarefas, foco e materiais).';
export const TEXTO_PADRAO_DOS_OUTROS_AGENTES =
  'Resposta de teste (fake): defina AI_PROVIDER=gemini para respostas reais.';

const doDia = (n: number, agora: Date) => diaDoProduto(new Date(agora.getTime() + n * 86_400_000));

function ultimaMensagemDaPessoa(mensagens: LlmMessage[]): string {
  for (let i = mensagens.length - 1; i >= 0; i--) {
    const m = mensagens[i];
    if (m?.role === 'user') return m.content;
  }
  return '';
}

/** Dados que a tool devolveu (`{ ok, data }` em JSON), ou undefined se não der para ler. */
function dadosDaTool(mensagem: Extract<LlmMessage, { role: 'tool' }>): Record<string, unknown> | undefined {
  try {
    const lido: unknown = JSON.parse(mensagem.content);
    if (typeof lido === 'object' && lido !== null && 'data' in lido) {
      const { data } = lido as { data: unknown };
      return typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : undefined;
    }
  } catch {
    // Resultado cortado ou fora do formato: segue sem os dados.
  }
  return undefined;
}

interface TarefaVista {
  id: string;
  status: string;
  duracaoMin: number | null;
}

function primeiraTarefaAberta(dados: Record<string, unknown> | undefined): TarefaVista | undefined {
  const tarefas = dados?.tarefas;
  if (!Array.isArray(tarefas)) return undefined;
  for (const t of tarefas as Record<string, unknown>[]) {
    if (typeof t.id === 'string' && t.status !== 'concluida') {
      return { id: t.id, status: String(t.status), duracaoMin: typeof t.duracaoMin === 'number' ? t.duracaoMin : null };
    }
  }
  return undefined;
}

/** Próximo passo do roteiro, ou undefined (o fake então falha como sempre falhou com a fila vazia). */
export function roteiroDoFake(chamada: FakeCall, agora: Date = new Date()): FakeStep | undefined {
  if (chamada.kind !== 'generate') return undefined; // resumos e roteiros estruturados seguem exigindo fila
  const { messages, tools = [] } = chamada.params as GenerateParams;
  if (!tools.some((t) => t.name === 'propor_plano')) return step.text(TEXTO_PADRAO_DOS_OUTROS_AGENTES);

  const pedido = ultimaMensagemDaPessoa(messages);
  const ultima = messages.at(-1);

  if (ultima?.role === 'tool') {
    if (ultima.name === 'propor_plano') return step.text('Montei uma proposta. Confira e confirme se estiver boa.');
    if (ultima.name === 'consultar_foco')
      return step.text('Olhei suas sessões de foco dos últimos 7 dias. Siga no ritmo!');
    if (ultima.name === 'listar_tarefas') {
      const dados = dadosDaTool(ultima);
      if (!PEDIDO_DE_PLANO.test(pedido)) {
        const total = typeof dados?.total === 'number' ? dados.total : 0;
        return step.text(
          total === 0
            ? 'Você não tem tarefas de estudo planejadas.'
            : `Você tem ${String(total)} ${total === 1 ? 'tarefa' : 'tarefas'} para estudar.`,
        );
      }
      const aberta = primeiraTarefaAberta(dados);
      const itens: Record<string, unknown>[] = [
        { acao: 'criar', titulo: 'Revisar para a prova', dataPlanejada: doDia(1, agora), duracaoMin: 60 },
      ];
      if (aberta) {
        itens.push({
          acao: 'reagendar',
          tarefaId: aberta.id,
          dataPlanejada: doDia(2, agora),
          duracaoMin: aberta.duracaoMin ?? 45,
        });
      }
      return step.toolCalls({
        name: 'propor_plano',
        args: {
          explicacao: 'Plano de teste: uma revisão amanhã e, se houver, o reagendamento da sua primeira tarefa.',
          itens,
        },
      });
    }
  }

  if (FORA_DOS_ESTUDOS.test(pedido)) return step.text(TEXTO_DE_RECUSA);
  if (RENDIMENTO.test(pedido)) {
    return step.toolCalls({ name: 'consultar_foco', args: { de: doDia(-6, agora), ate: doDia(0, agora) } });
  }
  return step.toolCalls('listar_tarefas');
}
