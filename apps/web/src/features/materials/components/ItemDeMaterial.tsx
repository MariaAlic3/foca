import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { ErroApi, MENSAGEM_GENERICA } from '@/lib/api/cliente';
import { FUSO_DO_USUARIO, paraFusoDoUsuario } from '@/lib/datas/datas';
import { Button } from '@/lib/ui/button';
import { CHAVE_DOS_MATERIAIS } from '../hooks/useMateriais';
import { listarResumos } from '../services/materiais';
import { buscarResumo, gerarResumo } from '../services/resumos';
import {
  NOMES_DOS_TIPOS,
  type Material,
  type Resumo,
  type ResumoNaLista,
  type TamanhoDoResumo,
} from '../types/material';
import { ExcluirMaterial } from './ExcluirMaterial';
import { ListenButton } from '@/features/voice/components/ListenButton';
import { ResumoExibido, textoParaOuvir } from './ResumoExibido';

export const AVISO_RESUMO_SALVO = 'A resposta demorou para chegar, mas o resumo foi salvo.';
export const AVISO_AINDA_GERANDO =
  'Não recebemos a resposta. O resumo ainda pode estar sendo gerado. Confira de novo em instantes, antes de pedir outro, para não gastar a cota duas vezes.';

interface PropsItemDeMaterial {
  material: Material;
  /** Resumos deste material, do mais recente ao mais antigo. */
  resumos: ResumoNaLista[];
  /** Falso na aba Conteúdos, que só resume: excluir fica na aba Materiais. */
  permitirExcluir?: boolean;
}

type Etapa = 'ocioso' | 'gerando' | 'conferindo' | 'abrindo';

export function ItemDeMaterial({ material, resumos, permitirExcluir = true }: PropsItemDeMaterial) {
  const cliente = useQueryClient();
  const idDoGrupo = useId();
  const idDoResumo = useId();
  const [tamanho, setTamanho] = useState<TamanhoDoResumo>('medio');
  const [etapa, setEtapa] = useState<Etapa>('ocioso');
  const [resumoMostrado, setResumoMostrado] = useState<Resumo | null>(null);
  /** RSF-14: "Ocultar resumo" só recolhe. O conteúdo fica guardado, e abrir de novo não chama a API. */
  const [recolhido, setRecolhido] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  const ultimo = resumos[0];
  const temResumo = resumoMostrado !== null || ultimo !== undefined;
  const aberto = resumoMostrado !== null && !recolhido;
  const ocupado = etapa !== 'ocioso';

  /** Atualiza a lista em segundo plano: o botão não espera o recarregamento para voltar a ficar ativo. */
  function atualizarLista() {
    void cliente.invalidateQueries({ queryKey: CHAVE_DOS_MATERIAIS });
  }

  /** RSF-07: o conteúdo do último resumo só é buscado quando a pessoa pede. */
  async function verResumo() {
    if (resumoMostrado) {
      setRecolhido(false);
      return;
    }
    if (!ultimo) return;
    setErro('');
    setAviso('');
    setEtapa('abrindo');
    try {
      setResumoMostrado(await buscarResumo(ultimo.id));
      setRecolhido(false);
    } catch (falha) {
      setErro(falha instanceof ErroApi ? falha.mensagem : MENSAGEM_GENERICA);
    } finally {
      setEtapa('ocioso');
    }
  }

  /**
   * RSF-13: o POST não teve resposta (rede ou 90 s). O resumo pode ter sido salvo mesmo assim, então confere uma vez
   * por GET /summaries, comparando com o que o material já tinha, antes de liberar o botão. Sem repetir o POST.
   */
  async function conferirSeFoiSalvo(idsAntes: ReadonlySet<string>) {
    setEtapa('conferindo');
    try {
      const todos = await listarResumos();
      const novo = todos.find((r) => r.materialId === material.id && !idsAntes.has(r.id));
      if (novo) {
        setResumoMostrado(await buscarResumo(novo.id));
        setRecolhido(false);
        setAviso(AVISO_RESUMO_SALVO);
        atualizarLista();
      } else {
        setAviso(AVISO_AINDA_GERANDO);
      }
    } catch {
      // Nem a conferência respondeu: o aviso é o mesmo, porque o resumo ainda pode estar sendo gerado.
      setAviso(AVISO_AINDA_GERANDO);
    } finally {
      setEtapa('ocioso');
    }
  }

  async function resumir() {
    setErro('');
    setAviso('');
    setEtapa('gerando');
    const idsAntes = new Set(resumos.map((r) => r.id));
    try {
      const novo = await gerarResumo(material.id, tamanho);
      setResumoMostrado(novo);
      setRecolhido(false);
      setEtapa('ocioso');
      atualizarLista();
    } catch (falha) {
      if (falha instanceof ErroApi && falha.semResposta) {
        await conferirSeFoiSalvo(idsAntes);
        return;
      }
      // 429, 503 e outros: a mensagem é a da API e o resumo que já estava na tela continua lá (RSF-08, RSF-09).
      setErro(falha instanceof ErroApi ? falha.mensagem : MENSAGEM_GENERICA);
      setEtapa('ocioso');
    }
  }

  const rotuloDoBotao =
    etapa === 'gerando'
      ? 'Resumindo…'
      : etapa === 'conferindo'
        ? 'Conferindo…'
        : temResumo
          ? 'Resumir de novo'
          : 'Resumir';

  return (
    <li className="rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="min-w-0 text-base font-semibold break-words">{material.titulo}</h2>
        <span className="shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium text-muted-foreground">
          {NOMES_DOS_TIPOS[material.tipo]}
        </span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground tabular-nums">
        Criado em {paraFusoDoUsuario(material.criadoEm, FUSO_DO_USUARIO)}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <fieldset className="flex items-center gap-3" disabled={ocupado}>
          <legend className="sr-only">Tamanho do resumo de {material.titulo}</legend>
          {(['curto', 'medio'] as const).map((opcao) => (
            <label key={opcao} className="flex items-center gap-1 text-sm">
              <input
                type="radio"
                name={`tamanho-${idDoGrupo}`}
                value={opcao}
                checked={tamanho === opcao}
                onChange={() => {
                  setTamanho(opcao);
                }}
              />
              {opcao === 'curto' ? 'Curto' : 'Médio'}
            </label>
          ))}
        </fieldset>

        <Button
          type="button"
          size="sm"
          disabled={ocupado}
          aria-busy={etapa === 'gerando' || etapa === 'conferindo'}
          aria-label={`${rotuloDoBotao.replace('…', '')} ${material.titulo}`}
          onClick={() => {
            void resumir();
          }}
        >
          {rotuloDoBotao}
        </Button>

        {temResumo && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={ocupado}
            aria-expanded={aberto}
            aria-controls={aberto ? idDoResumo : undefined}
            aria-label={`${aberto ? 'Ocultar' : 'Ver'} resumo de ${material.titulo}`}
            onClick={() => {
              if (aberto) setRecolhido(true);
              else void verResumo();
            }}
          >
            {etapa === 'abrindo' ? 'Abrindo…' : aberto ? 'Ocultar resumo' : 'Ver resumo'}
          </Button>
        )}

        {permitirExcluir && <ExcluirMaterial id={material.id} titulo={material.titulo} />}
      </div>

      {erro && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {erro}
        </p>
      )}
      {aviso && (
        <p role="status" className="mt-3 rounded border border-dashed bg-muted p-3 text-sm">
          {aviso}
        </p>
      )}

      {aberto && <ResumoExibido id={idDoResumo} resumo={resumoMostrado} />}
      {aberto && (
        <div className="mt-2">
          <ListenButton texto={textoParaOuvir(resumoMostrado)} rotulo={`resumo ${resumoMostrado.titulo}`} />
        </div>
      )}
    </li>
  );
}
