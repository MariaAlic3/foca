// Guarda de segredos (spec GSE): impede que chaves, senhas de banco e arquivos de ambiente entrem no repositório.
// Uso: `node tools/secret-scan.mjs` confere os arquivos em stage (pre-commit);
//      `node tools/secret-scan.mjs --all` confere todos os arquivos versionados (CI, `npm run secrets:check`).
// Nunca imprime o valor encontrado: só o arquivo, a linha e o tipo de segredo.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

/** Linha com este texto é ignorada (para fixtures de teste que precisam parecer um segredo). */
export const MARCA_DE_PERMISSAO = 'secret-scan:allow';

/** Chaves e tokens com formato próprio. */
export const PADROES = [
  { motivo: 'chave da API do Gemini (AIza...)', regex: /AIza[0-9A-Za-z_-]{35}/ },
  { motivo: 'chave da API da Groq (gsk_...)', regex: /gsk_[0-9A-Za-z]{20,}/ },
  { motivo: 'token do GitHub', regex: /\bgh[pousr]_[0-9A-Za-z]{30,}/ },
  { motivo: 'token do GitHub (fine-grained)', regex: /github_pat_[0-9A-Za-z_]{40,}/ },
  { motivo: 'chave da API da Neon (napi_...)', regex: /\bnapi_[0-9a-z]{30,}/ },
  { motivo: 'senha gerada pela Neon (npg_...)', regex: /\bnpg_[0-9A-Za-z]{8,}/ },
  { motivo: 'chave secreta (sk-...)', regex: /\bsk-[0-9A-Za-z_-]{32,}/ },
  { motivo: 'chave de acesso da AWS', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { motivo: 'chave privada', regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
];

const URL_DE_BANCO = /postgres(?:ql)?:\/\/([^\s:@/'"`]+):([^\s@/'"`]+)@([^\s/?'"`]+)/g;
const HOSTS_LOCAIS = /^(localhost|127\.0\.0\.1|\[::1\]|postgres|db)(:\d+)?$/i;
/** Senhas que são claramente de exemplo ou de teste, e marcas de lugar. */
const SENHAS_DE_EXEMPLO =
  /^(postgres|password|senha|senha123|secret|example|exemplo|test|teste|ci-only-secret|\*+|x+)$/i;

/** URL de banco com senha de verdade (host remoto e senha que não é de exemplo nem marca de lugar). */
function urlDeBancoComSenha(linha) {
  for (const [, , senha, host] of linha.matchAll(URL_DE_BANCO)) {
    if (HOSTS_LOCAIS.test(host)) continue;
    if (SENHAS_DE_EXEMPLO.test(senha)) continue;
    if (senha.length < 8) continue; // senha de verdade (Neon, etc.) é longa; "p" ou "abc" é exemplo
    if (/[${}<>]/.test(senha)) continue; // ${VAR}, <senha>, {{senha}}
    return true;
  }
  return false;
}

/** Arquivos que nunca devem entrar no Git, pelo caminho. `.env.example` é a exceção. */
export function caminhoProibido(caminho) {
  const normal = caminho.replaceAll('\\', '/');
  const nome = normal.split('/').pop() ?? '';
  if (/^\.env(\..+)?$/.test(nome) && nome !== '.env.example') return 'arquivo de ambiente (.env)';
  if (/(^|\/)\.neon(\/|$)/.test(normal)) return 'contexto local do Neon (.neon)';
  if (/\.(pem|key|p12|pfx)$/i.test(nome)) return 'arquivo de chave ou certificado';
  if (/^(credentials|service-account)[^/]*\.json$/i.test(nome)) return 'arquivo de credenciais';
  return null;
}

/** Em `.env.example` as variáveis secretas ficam vazias: aqui não pode haver valor. */
const NOME_SECRETO = /(API_KEY|SECRET|TOKEN|PASSWORD|DSN|DATABASE_URL)/;

function valorEmExemplo(linha) {
  const m = /^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(linha);
  if (!m?.[1] || !NOME_SECRETO.test(m[1])) return false;
  const valor = (m[2] ?? '').replace(/^["']|["']$/g, '');
  if (valor === '') return false;
  // Banco local de exemplo é permitido (está no AGENTS.md).
  if (/^postgres(ql)?:\/\/postgres:postgres@(localhost|127\.0\.0\.1)/.test(valor)) return false;
  return true;
}

/**
 * Procura segredos no texto de um arquivo. Devolve `{ linha, motivo }` sem o valor.
 * @param {string} caminho caminho relativo (decide se é um `.env.example`)
 * @param {string} texto conteúdo do arquivo
 */
export function procurarSegredos(caminho, texto) {
  const achados = [];
  const ehExemplo = path.posix.basename(caminho.replaceAll('\\', '/')).startsWith('.env.example');
  texto.split(/\r?\n/).forEach((conteudo, i) => {
    if (conteudo.includes(MARCA_DE_PERMISSAO)) return;
    const linha = i + 1;
    for (const { motivo, regex } of PADROES) {
      if (regex.test(conteudo)) achados.push({ linha, motivo });
    }
    if (urlDeBancoComSenha(conteudo)) achados.push({ linha, motivo: 'URL de banco com senha' });
    if (ehExemplo && valorEmExemplo(conteudo)) {
      achados.push({ linha, motivo: 'valor preenchido em .env.example (deixe vazio)' });
    }
  });
  return achados;
}

/** Confere os arquivos e devolve os problemas: `{ caminho, linha?, motivo }`. `lerArquivo` devolve o texto ou null. */
export function conferirArquivos(caminhos, lerArquivo) {
  const problemas = [];
  for (const caminho of caminhos) {
    const proibido = caminhoProibido(caminho);
    if (proibido) {
      problemas.push({ caminho, motivo: `não deve ser versionado: ${proibido}` });
      continue;
    }
    const texto = lerArquivo(caminho);
    if (texto === null) continue;
    for (const { linha, motivo } of procurarSegredos(caminho, texto)) problemas.push({ caminho, linha, motivo });
  }
  return problemas;
}

const LIMITE_DE_BYTES = 1_000_000;

function git(...args) {
  return execFileSync('git', args, { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 });
}

function listar(modo) {
  const saida =
    modo === 'all' ? git('ls-files', '-z') : git('diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z');
  return saida.toString('utf8').split('\0').filter(Boolean);
}

/** Texto do arquivo como vai para o commit (em stage) ou como está no Git (`--all`); null se for binário ou grande. */
function lerDoGit(modo) {
  return (caminho) => {
    try {
      const bruto = git('show', modo === 'all' ? `HEAD:${caminho}` : `:${caminho}`);
      if (bruto.length > LIMITE_DE_BYTES || bruto.includes(0)) return null;
      return bruto.toString('utf8');
    } catch {
      return null;
    }
  };
}

// Só roda como script (o teste importa este arquivo apenas para usar as funções).
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const modo = process.argv.includes('--all') ? 'all' : 'staged';
  const problemas = conferirArquivos(listar(modo), lerDoGit(modo));
  if (problemas.length > 0) {
    process.stderr.write('\nPossível segredo ou arquivo sigiloso no commit (o valor não é mostrado):\n');
    for (const { caminho, linha, motivo } of problemas) {
      process.stderr.write(`  ${caminho}${linha ? `:${String(linha)}` : ''}  ${motivo}\n`);
    }
    process.stderr.write(
      '\nTire o segredo do arquivo (use o .env, que fica fora do Git) e rode o commit de novo.\n' +
        `Se for um valor falso de teste, ponha "${MARCA_DE_PERMISSAO}" na mesma linha.\n` +
        'Se uma chave real já foi colada em algum arquivo, revogue-a no painel do provedor.\n',
    );
    process.exit(1);
  }
}
