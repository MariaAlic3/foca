import {
  BookOpen,
  CalendarDays,
  ListChecks,
  LogOut,
  Menu,
  Moon,
  Sparkles,
  Timer,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useAcaoSair } from '@/features/auth/hooks/useAcaoSair';
import { confirmarSaida } from '@/lib/saida/travaDeSaida';
import { LinkDePrivacidade } from '@/features/privacidade/LinkDePrivacidade';
import { Button } from '@/lib/ui/button';
import { cn } from '@/lib/utils';
import { useTema } from './useTema';

const ABAS = ['Tarefas', 'Foco', 'Materiais', 'Planejar', 'Conteúdos'] as const;

const MENSAGEM_DE_SAIDA =
  'Você tem uma gravação de áudio que ainda não foi enviada. Se sair, ela será perdida. Sair mesmo assim?';

export type Aba = (typeof ABAS)[number];

const ICONES_DAS_ABAS: Record<Aba, LucideIcon> = {
  Tarefas: ListChecks,
  Foco: Timer,
  Materiais: BookOpen,
  Planejar: CalendarDays,
  Conteúdos: Sparkles,
};

const ABAS_EM_BREVE: readonly Aba[] = ['Materiais', 'Conteúdos'];

interface PropsCasca {
  /** Conteúdo de cada aba que já tem tela própria; as demais mostram só o título. */
  telas?: Partial<Record<Aba, ReactNode>>;
}

/** Abaixo de 481 px a navegação vira um botão de menu (FRO-09). */
export function Casca({ telas = {} }: PropsCasca) {
  const [abaAtual, setAbaAtual] = useState<Aba>('Tarefas');
  const [menuAberto, setMenuAberto] = useState(false);
  const { escuro, alternar } = useTema();
  const aoSair = useAcaoSair();

  function selecionar(aba: Aba) {
    setAbaAtual(aba);
    setMenuAberto(false);
  }

  return (
    <div className="grid min-h-screen content-start bg-background min-[481px]:grid-cols-[240px_1fr] min-[481px]:content-stretch">
      <Button
        type="button"
        variant="outline"
        className="m-3 w-fit min-[481px]:hidden"
        aria-expanded={menuAberto}
        aria-controls="menu-areas"
        onClick={() => {
          setMenuAberto((aberto) => !aberto);
        }}
      >
        {menuAberto ? (
          <X data-icon="inline-start" aria-hidden="true" />
        ) : (
          <Menu data-icon="inline-start" aria-hidden="true" />
        )}
        {menuAberto ? 'Fechar menu' : 'Abrir menu'}
      </Button>

      <nav
        id="menu-areas"
        aria-label="Áreas do FOCA"
        className={cn('flex flex-col gap-1 bg-card p-4 min-[481px]:border-r', !menuAberto && 'max-[480px]:hidden')}
      >
        {ABAS.map((aba) => {
          const Icone = ICONES_DAS_ABAS[aba];
          return (
            <Button
              key={aba}
              type="button"
              variant={aba === abaAtual ? 'secondary' : 'ghost'}
              className="justify-start"
              aria-current={aba === abaAtual ? 'page' : undefined}
              onClick={() => {
                selecionar(aba);
              }}
            >
              <Icone data-icon="inline-start" aria-hidden="true" />
              {aba}
            </Button>
          );
        })}
      </nav>

      <main className="min-w-0 p-6 max-[480px]:p-4">
        <div className="flex justify-end gap-2">
          {aoSair && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (confirmarSaida(MENSAGEM_DE_SAIDA)) aoSair();
              }}
            >
              <LogOut data-icon="inline-start" aria-hidden="true" />
              Sair
            </Button>
          )}
          <Button
            type="button"
            size="icon"
            variant={escuro ? 'secondary' : 'outline'}
            aria-label="Tema escuro"
            title="Tema escuro"
            aria-pressed={escuro}
            onClick={alternar}
          >
            <Moon aria-hidden="true" />
          </Button>
        </div>
        <h1 className="mt-4 text-2xl font-semibold">{abaAtual}</h1>
        {ABAS_EM_BREVE.includes(abaAtual) && !(abaAtual in telas) && (
          <p className="mt-2 text-muted-foreground">A funcionalidade chega em breve.</p>
        )}
        {/* Telas ficam montadas e as inativas, escondidas: o timer de foco segue ao trocar de aba (TFO-05). */}
        {(Object.entries(telas) as [Aba, ReactNode][]).map(([aba, tela]) => (
          <div key={aba} hidden={aba !== abaAtual}>
            {tela}
          </div>
        ))}
        <footer className="mt-8 border-t pt-4">
          <LinkDePrivacidade />
        </footer>
      </main>
    </div>
  );
}
