import { useState } from 'react';
import { useMateriais } from '@/features/materials/hooks/useMateriais';
import { buscarResumo } from '@/features/materials/services/resumos';
import type { Resumo, ResumoNaLista } from '@/features/materials/types/material';
import { ErroApi, MENSAGEM_GENERICA } from '@/lib/api/cliente';
import { Consulta } from '@/lib/api/Consulta';
import { FUSO_DO_USUARIO, paraFusoDoUsuario } from '@/lib/datas/datas';
import { Button } from '@/lib/ui/button';
import { CartaoDeResumo } from './CartoesDeConteudo';

function ItemDeResumo({ resumo }: { resumo: ResumoNaLista }) {
  const [conteudo, setConteudo] = useState<Resumo | null>(null);
  const [aberto, setAberto] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');

  /** O conteúdo só é buscado quando a pessoa pede, e uma vez só: abrir de novo não chama a API (RSF-07, RSF-14). */
  async function alternar() {
    if (aberto || conteudo) {
      setAberto(!aberto);
      return;
    }
    setErro('');
    setCarregando(true);
    try {
      setConteudo(await buscarResumo(resumo.id));
      setAberto(true);
    } catch (falha) {
      setErro(falha instanceof ErroApi ? falha.mensagem : MENSAGEM_GENERICA);
    } finally {
      setCarregando(false);
    }
  }

  return (
    <li className="rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-semibold break-words">{resumo.titulo}</h3>
          <p className="text-sm text-muted-foreground tabular-nums">
            Criado em {paraFusoDoUsuario(resumo.criadoEm, FUSO_DO_USUARIO)}
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={carregando}
          aria-expanded={aberto}
          aria-label={`${aberto ? 'Ocultar' : 'Ver'} resumo ${resumo.titulo}`}
          onClick={() => void alternar()}
        >
          {carregando ? 'Abrindo…' : aberto ? 'Ocultar' : 'Ver resumo'}
        </Button>
      </div>
      {erro && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {erro}
        </p>
      )}
      {aberto && conteudo && <CartaoDeResumo resumo={conteudo} />}
    </li>
  );
}

/** Todos os resumos da pessoa, do mais recente ao mais antigo, sem o conteúdo (uma única chamada). */
export function ListaDeResumos() {
  const { estado, tentarNovamente } = useMateriais();

  return (
    <section aria-labelledby="titulo-lista-de-resumos" className="flex flex-col gap-3">
      <h2 id="titulo-lista-de-resumos" className="text-lg font-semibold">
        Seus resumos
      </h2>
      <Consulta estado={estado} tentarNovamente={tentarNovamente}>
        {({ resumos }) =>
          resumos.length === 0 ? (
            <p className="rounded-lg border border-dashed p-6 text-sm">
              Nenhum resumo ainda. Peça ao agente ou use o botão Resumir em um material.
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {resumos.map((resumo) => (
                <ItemDeResumo key={resumo.id} resumo={resumo} />
              ))}
            </ul>
          )
        }
      </Consulta>
    </section>
  );
}
