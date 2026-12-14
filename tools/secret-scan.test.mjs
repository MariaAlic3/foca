import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { caminhoProibido, conferirArquivos, MARCA_DE_PERMISSAO, procurarSegredos } from './secret-scan.mjs';

// Os valores são montados aqui para este arquivo não conter nada que pareça um segredo de verdade.
const GEMINI = 'AI' + 'za' + 'A'.repeat(35);
const GROQ = 'gs' + 'k_' + 'b'.repeat(40);
const GITHUB = 'gh' + 'p_' + 'c'.repeat(36);
const SENHA_REAL = 'q' + 'W3rTy' + '9'.repeat(10);
const URL_NEON = `postgresql://dono:${SENHA_REAL}@ep-exemplo-123.sa-east-1.aws.neon.tech/neondb?sslmode=require`;

function motivos(caminho, texto) {
  return procurarSegredos(caminho, texto).map((a) => a.motivo);
}

describe('guarda de segredos', () => {
  it('GSE-01: bloqueia chave do Gemini, da Groq e token do GitHub em qualquer arquivo', () => {
    assert.deepEqual(motivos('apps/api/src/x.ts', `const k = '${GEMINI}';`), ['chave da API do Gemini (AIza...)']);
    assert.deepEqual(motivos('docs/a.md', `GROQ_API_KEY=${GROQ}`), ['chave da API da Groq (gsk_...)']);
    assert.deepEqual(motivos('.github/x.yml', `token: ${GITHUB}`), ['token do GitHub']);
    assert.deepEqual(motivos('a.pem', '-----BEGIN ' + 'RSA PRIVATE KEY-----'), ['chave privada']);
  });

  it('GSE-01: texto comum e valores curtos não disparam', () => {
    assert.deepEqual(procurarSegredos('docs/a.md', 'A chave começa com AIza e a da Groq com gsk_ (nada mais).'), []);
    assert.deepEqual(procurarSegredos('x.ts', "const AI_PROVIDER = 'gemini'; // GEMINI_API_KEY vem do .env"), []);
  });

  it('GSE-02: bloqueia URL de banco com senha real e libera localhost, exemplos e marcas de lugar', () => {
    assert.deepEqual(motivos('render.yaml', `value: ${URL_NEON}`), ['URL de banco com senha']);
    for (const liberada of [
      'postgresql://postgres:postgres@localhost:5432/postgres',
      'postgresql://postgres:postgres@127.0.0.1:5433/estudos_test',
      'postgresql://user:***@ep-x.neon.tech/db',
      'postgresql://user:${SENHA}@ep-x.neon.tech/db',
      'postgresql://user:<senha>@ep-x.neon.tech/db',
      'postgresql://usuario:senha@host.exemplo.com/db',
      'postgresql://u:p@ep-abc.neon.tech/estudos_e2e',
    ]) {
      assert.deepEqual(procurarSegredos('docs/deploy.md', liberada), [], liberada);
    }
  });

  it('GSE-03: bloqueia .env, .neon, chaves e credenciais pelo caminho, e libera os .env.example', () => {
    for (const proibido of [
      '.env',
      '.env.local',
      'apps/api/.env.production',
      'apps/web/.env.local',
      '.neon',
      '.neon/context.json',
      'certs/site.pem',
      'chave.key',
      'credentials.json',
      'infra/service-account-prod.json',
    ]) {
      assert.ok(caminhoProibido(proibido), proibido);
    }
    for (const liberado of ['.env.example', 'apps/api/.env.example', 'apps/web/.env.example', 'README.md']) {
      assert.equal(caminhoProibido(liberado), null, liberado);
    }
  });

  it('GSE-04: em .env.example, variável secreta com valor é bloqueada; vazia e banco local passam', () => {
    assert.deepEqual(motivos('.env.example', 'GEMINI_API_KEY=algum-valor'), [
      'valor preenchido em .env.example (deixe vazio)',
    ]);
    assert.deepEqual(motivos('apps/api/.env.example', 'BETTER_AUTH_SECRET=meu-segredo'), [
      'valor preenchido em .env.example (deixe vazio)',
    ]);
    assert.deepEqual(motivos('.env.example', 'SENTRY_DSN="https://abc@o1.ingest.sentry.io/2"'), [
      'valor preenchido em .env.example (deixe vazio)',
    ]);
    for (const ok of [
      'GEMINI_API_KEY=',
      'DATABASE_URL=',
      'DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres',
      'AI_PROVIDER=gemini',
      'TRUST_PROXY=0',
      '# GROQ_API_KEY=cole-aqui',
    ]) {
      assert.deepEqual(procurarSegredos('.env.example', ok), [], ok);
    }
    // Fora do .env.example, a mesma linha é só configuração de exemplo em um doc.
    assert.deepEqual(procurarSegredos('docs/a.md', 'GEMINI_API_KEY=algum-valor'), []);
  });

  it('GSE-05: o relatório traz arquivo, linha e motivo, nunca o valor encontrado', () => {
    const arquivos = { 'a.ts': `linha 1\nconst k = '${GEMINI}';\n`, '.env': `GEMINI_API_KEY=${GEMINI}` };
    const problemas = conferirArquivos(Object.keys(arquivos), (c) => arquivos[c]);

    assert.deepEqual(problemas, [
      { caminho: 'a.ts', linha: 2, motivo: 'chave da API do Gemini (AIza...)' },
      { caminho: '.env', motivo: 'não deve ser versionado: arquivo de ambiente (.env)' },
    ]);
    assert.ok(!JSON.stringify(problemas).includes(GEMINI));
  });

  it('GSE-06: arquivo binário ou grande (lerArquivo devolve null) é ignorado', () => {
    assert.deepEqual(
      conferirArquivos(['logo.png'], () => null),
      [],
    );
  });

  it('GSE-07: a marca de permissão libera só a linha em que está (fixture de teste)', () => {
    const texto = `const fixture = '${GEMINI}'; // ${MARCA_DE_PERMISSAO}\nconst real = '${GEMINI}';`;

    assert.deepEqual(procurarSegredos('x.test.ts', texto), [{ linha: 2, motivo: 'chave da API do Gemini (AIza...)' }]);
  });
});
