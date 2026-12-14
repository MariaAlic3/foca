import { ItemDeMaterial } from '@/features/materials/components/ItemDeMaterial';
import { useMateriais } from '@/features/materials/hooks/useMateriais';
import { Consulta } from '@/lib/api/Consulta';

/** Botão Resumir em cada material (CON-14): o mesmo item da aba Materiais, sem o Excluir. */
export function MateriaisParaResumir() {
  const { estado, tentarNovamente } = useMateriais();

  return (
    <section aria-labelledby="titulo-materiais-para-resumir" className="flex flex-col gap-3">
      <h2 id="titulo-materiais-para-resumir" className="text-lg font-semibold">
        Resumir um material
      </h2>
      <Consulta estado={estado} tentarNovamente={tentarNovamente}>
        {({ materiais, resumos }) =>
          materiais.length === 0 ? (
            <p className="rounded-lg border border-dashed p-6 text-sm">
              Você ainda não tem materiais. Envie um na aba Materiais para resumir.
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {materiais.map((material) => (
                <ItemDeMaterial
                  key={material.id}
                  material={material}
                  resumos={resumos.filter((r) => r.materialId === material.id)}
                  permitirExcluir={false}
                />
              ))}
            </ul>
          )
        }
      </Consulta>
    </section>
  );
}
