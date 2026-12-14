import type { Resumo } from '../types/material';

/** Texto lido pelo Ouvir do navegador: título, resumo e pontos-chave. */
export function textoParaOuvir(resumo: Resumo): string {
  return [resumo.titulo, resumo.resumo, ...resumo.pontosChave].join('. ');
}

/**
 * Título, resumo, pontos-chave e perguntas de revisão (RSF-06). Tudo entra como texto puro: o React escapa o
 * conteúdo, e o resumo vem de um modelo a partir de texto da pessoa, então nunca vira HTML (RSF-11).
 */
export function ResumoExibido({ resumo, id }: { resumo: Resumo; id?: string }) {
  return (
    <section id={id} aria-label={`Resumo: ${resumo.titulo}`} className="mt-3 rounded-lg border bg-muted/40 p-4">
      <h3 className="text-base font-semibold break-words">{resumo.titulo}</h3>
      <p className="mt-2 text-sm whitespace-pre-line break-words">{resumo.resumo}</p>

      <h4 className="mt-4 text-sm font-semibold">Pontos-chave</h4>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
        {resumo.pontosChave.map((ponto, i) => (
          <li key={`${String(i)}-${ponto}`} className="break-words">
            {ponto}
          </li>
        ))}
      </ul>

      <h4 className="mt-4 text-sm font-semibold">Perguntas de revisão</h4>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
        {resumo.perguntasRevisao.map((pergunta, i) => (
          <li key={`${String(i)}-${pergunta}`} className="break-words">
            {pergunta}
          </li>
        ))}
      </ul>
    </section>
  );
}
