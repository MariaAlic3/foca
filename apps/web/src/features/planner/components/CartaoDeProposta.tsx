import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ErroApi, MENSAGEM_GENERICA } from '@/lib/api/cliente';
import { FUSO_DO_USUARIO, paraFusoDoUsuario } from '@/lib/datas/datas';
import { Button } from '@/lib/ui/button';
import { CHAVE_DAS_TAREFAS } from '@/features/tasks/hooks/useTarefas';
import { confirmarProposta, rejeitarProposta } from '../services/planejador';
import type { ItemDeProposta, Proposta } from '../types/planejador';

/** "AAAA-MM-DD" para "DD/MM/AAAA", sem passar por Date (evita virar o dia anterior por causa do fuso). */
function diaParaExibir(dia: string): string {
  const [ano, mes, dia2] = dia.split('-');
  return ano && mes && dia2 ? `${dia2}/${mes}/${ano}` : dia;
}

function descreverItem(item: ItemDeProposta): string {
  const titulo = item.titulo ?? 'Tarefa';
  const materia = item.materia ? ` (${item.materia})` : '';
  const quando = `${diaParaExibir(item.dataPlanejada)}, ${String(item.duracaoMin)} min`;
  if (item.acao === 'criar') return `Criar: ${titulo}${materia}, ${quando}`;
  const antes = item.dataAnterior
    ? ` (antes: ${paraFusoDoUsuario(item.dataAnterior, FUSO_DO_USUARIO).slice(0, 10)})`
    : ' (antes sem data)';
  return `Reagendar: ${titulo}${materia}, ${quando}${antes}`;
}

function resumoDaConfirmacao(criadas: number, reagendadas: number): string {
  const partes = [];
  if (criadas > 0) partes.push(`${String(criadas)} ${criadas === 1 ? 'tarefa criada' : 'tarefas criadas'}`);
  if (reagendadas > 0)
    partes.push(`${String(reagendadas)} ${reagendadas === 1 ? 'tarefa reagendada' : 'tarefas reagendadas'}`);
  return partes.length > 0 ? `Plano aplicado: ${partes.join(' e ')}.` : 'Plano aplicado.';
}

type Decisao = { tipo: 'aberta' } | { tipo: 'decidindo' } | { tipo: 'feita'; texto: string };

interface PropsCartaoDeProposta {
  proposta: Proposta;
}

/** Cartão com Confirmar e Rejeitar: nada muda nas tarefas antes do clique (AGE-04). */
export function CartaoDeProposta({ proposta }: PropsCartaoDeProposta) {
  const cliente = useQueryClient();
  const [decisao, setDecisao] = useState<Decisao>({ tipo: 'aberta' });
  const [erro, setErro] = useState('');
  const decidindo = decisao.tipo === 'decidindo';
  const encerrada = decisao.tipo === 'feita';

  async function decidir(confirmar: boolean) {
    setErro('');
    setDecisao({ tipo: 'decidindo' });
    try {
      if (confirmar) {
        const resultado = await confirmarProposta(proposta.id);
        // As tarefas mudaram: a aba Tarefas (que fica montada) precisa buscar a lista de novo (PLA-06).
        void cliente.invalidateQueries({ queryKey: CHAVE_DAS_TAREFAS });
        setDecisao({
          tipo: 'feita',
          texto: resumoDaConfirmacao(resultado.criadas ?? 0, resultado.reagendadas ?? 0),
        });
      } else {
        await rejeitarProposta(proposta.id);
        setDecisao({ tipo: 'feita', texto: 'Proposta rejeitada. Nada foi alterado.' });
      }
    } catch (falha) {
      setErro(falha instanceof ErroApi ? falha.mensagem : MENSAGEM_GENERICA);
      setDecisao({ tipo: 'aberta' });
    }
  }

  return (
    <section aria-label="Proposta de plano" className="mt-3 rounded-lg border bg-card p-4">
      <h3 className="text-base font-semibold">Proposta de plano</h3>
      {/* Texto escrito pelo modelo a partir de dados da pessoa: entra como texto puro (PLA-13). */}
      <p className="mt-2 text-sm whitespace-pre-line break-words">{proposta.explicacao}</p>

      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
        {proposta.itens.map((item, i) => (
          <li key={`${String(i)}-${item.titulo ?? item.tarefaId ?? ''}`} className="break-words tabular-nums">
            {descreverItem(item)}
          </li>
        ))}
      </ul>

      {encerrada ? (
        <p role="status" className="mt-4 rounded border border-dashed bg-muted p-3 text-sm">
          {decisao.texto}
        </p>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            disabled={decidindo}
            aria-busy={decidindo}
            onClick={() => {
              void decidir(true);
            }}
          >
            Confirmar
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={decidindo}
            onClick={() => {
              void decidir(false);
            }}
          >
            Rejeitar
          </Button>
        </div>
      )}

      {erro && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {erro}
        </p>
      )}
    </section>
  );
}
