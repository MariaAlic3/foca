import { BookOpen } from 'lucide-react';
import { useSessao } from '@/features/auth/hooks/useSessao';
import { Consulta } from '@/lib/api/Consulta';
import { useMateriais } from '../hooks/useMateriais';
import type { ListaDeMateriais } from '../services/materiais';
import { EnvioDeMaterial } from './EnvioDeMaterial';
import { ItemDeMaterial } from './ItemDeMaterial';

function ListaOuVazio({ materiais, resumos }: ListaDeMateriais) {
  if (materiais.length === 0) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed p-6">
        <BookOpen className="size-6 text-muted-foreground" aria-hidden="true" />
        <p>Você ainda não tem materiais.</p>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {materiais.map((material) => (
        // A lista de resumos já vem do mais recente ao mais antigo: o primeiro de cada material é o último.
        <ItemDeMaterial
          key={material.id}
          material={material}
          resumos={resumos.filter((r) => r.materialId === material.id)}
        />
      ))}
    </ul>
  );
}

export function TelaDeMateriais() {
  const { estado, tentarNovamente } = useMateriais();
  const { sessao } = useSessao();

  return (
    <div className="mt-6 flex max-w-3xl flex-col gap-6">
      {sessao && <EnvioDeMaterial idPessoa={sessao.user.id} />}
      <Consulta estado={estado} tentarNovamente={tentarNovamente}>
        {(dados) => <ListaOuVazio {...dados} />}
      </Consulta>
    </div>
  );
}
