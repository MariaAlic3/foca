import { NaturalVoicePlayer } from '@/features/audio/components/NaturalVoicePlayer';
import { ResumoExibido } from '@/features/materials/components/ResumoExibido';
import { ListenButton } from '@/features/voice/components/ListenButton';
import type { Artifact } from '../types/conteudos';

type ArtifactDeResumo = Extract<Artifact, { tipo: 'resumo' }>;
type ArtifactDeAudio = Extract<Artifact, { tipo: 'audio' }>;

const NOMES_DOS_ESTILOS = { calmo: 'calma', animado: 'animada' } as const;

/** Texto lido pelo Ouvir do navegador: título, resumo e pontos-chave. */
function textoParaOuvir(resumo: ArtifactDeResumo): string {
  return [resumo.titulo, resumo.resumo, ...resumo.pontosChave].join('. ');
}

/** Resumo criado pelo agente: o mesmo conteúdo da aba Materiais, com Ouvir (voz do navegador, AV-01). */
export function CartaoDeResumo({ resumo }: { resumo: ArtifactDeResumo }) {
  return (
    <div>
      <ResumoExibido resumo={resumo} />
      <div className="mt-2">
        <ListenButton texto={textoParaOuvir(resumo)} rotulo={`resumo ${resumo.titulo}`} />
      </div>
    </div>
  );
}

/** Áudio preparado pelo agente: a voz natural é gerada só quando a pessoa pede (AV-02), com fallback (AV-03). */
export function CartaoDeAudio({ audio }: { audio: ArtifactDeAudio }) {
  return (
    <section aria-label="Áudio preparado" className="mt-3 flex flex-col gap-2 rounded-lg border bg-muted/40 p-4">
      <h3 className="text-base font-semibold">Áudio preparado</h3>
      <p className="text-sm text-muted-foreground">
        Narração em voz {NOMES_DOS_ESTILOS[audio.estilo]}, {audio.caracteres.toLocaleString('pt-BR')} caracteres.
      </p>
      <NaturalVoicePlayer audioId={audio.id} texto={audio.textoFinal} />
    </section>
  );
}

/** Um cartão por conteúdo criado na execução, na ordem em que foram criados. */
export function CartoesDeConteudo({ artifacts }: { artifacts: Artifact[] }) {
  if (artifacts.length === 0) return null;
  return (
    <div className="mt-2 flex flex-col gap-3">
      {artifacts.map((artifact) =>
        artifact.tipo === 'resumo' ? (
          <CartaoDeResumo key={`resumo-${artifact.id}`} resumo={artifact} />
        ) : (
          <CartaoDeAudio key={`audio-${artifact.id}`} audio={artifact} />
        ),
      )}
    </div>
  );
}
