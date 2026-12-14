import { AvisoDeEnvio } from '@/features/privacidade/AvisoDeEnvio';
import { useAvisoDeEnvio } from '../hooks/useAvisoDeEnvio';
import { FormularioDeTexto } from './FormularioDeTexto';

interface PropsEnvioDeMaterial {
  idPessoa: string;
}

/** Área de envio de materiais. Antes do primeiro envio, só o aviso de privacidade aparece (MAT-09). */
export function EnvioDeMaterial({ idPessoa }: PropsEnvioDeMaterial) {
  const { confirmado, confirmar } = useAvisoDeEnvio(idPessoa);

  if (!confirmado) return <AvisoDeEnvio aoConfirmar={confirmar} />;
  return <FormularioDeTexto />;
}
