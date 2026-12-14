import { ChatDeConteudos } from './ChatDeConteudos';
import { ListaDeResumos } from './ListaDeResumos';
import { MateriaisParaResumir } from './MateriaisParaResumir';

export function TelaDeConteudos() {
  return (
    <div className="mt-6 flex max-w-3xl flex-col gap-8">
      <ChatDeConteudos />
      <MateriaisParaResumir />
      <ListaDeResumos />
    </div>
  );
}
