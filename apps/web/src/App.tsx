import { TelaDeConteudos } from './features/content/components/TelaDeConteudos';
import { TelaDeMateriais } from './features/materials/components/TelaDeMateriais';
import { TelaDoPlanejador } from './features/planner/components/TelaDoPlanejador';
import { TelaDeFoco } from './features/focus/components/TelaDeFoco';
import { TelaDeTarefas } from './features/tasks/components/TelaDeTarefas';
import { Casca } from './lib/layout/Casca';

export function App() {
  return (
    <Casca
      telas={{
        Tarefas: <TelaDeTarefas />,
        Foco: <TelaDeFoco />,
        Materiais: <TelaDeMateriais />,
        Planejar: <TelaDoPlanejador />,
        Conteúdos: <TelaDeConteudos />,
      }}
    />
  );
}
