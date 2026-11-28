// Grava o contexto real dos quatro agentes como dados dos testes Jest do recheioAgente.
// Uso: node capturar_contextos.mjs <contaId> <oportunidadeId> <propostaId>
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ORG = process.env.RCH_ORG || 'recheio';
const AQUI = dirname(fileURLToPath(import.meta.url));
const SAIDA = join(AQUI, '..', '..', 'force-app', 'main', 'default', 'lwc', 'recheioAgente', '__tests__', 'data');
const [conta, oportunidade, proposta] = process.argv.slice(2);
if (!proposta) {
    console.error('Uso: node capturar_contextos.mjs <contaId> <oportunidadeId> <propostaId>');
    process.exit(2);
}
mkdirSync(SAIDA, { recursive: true });

function contexto(modo, id) {
    const ficheiro = '/tmp/rch_contexto.apex';
    writeFileSync(
        ficheiro,
        `Object saida = RecheioAgenteController.contexto('${modo}', ${id ? `'${id}'` : 'null'});\n` +
            "System.debug('@@INI@@' + JSON.serialize(saida, true) + '@@FIM@@');\n"
    );
    const out = execFileSync('sf', ['apex', 'run', '-o', ORG, '-f', ficheiro, '--json'], {
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'ignore']
    });
    return JSON.parse(/\|DEBUG\|@@INI@@(.*?)@@FIM@@/s.exec(JSON.parse(out).result.logs)[1]);
}

for (const [modo, id] of [['territorio', null], ['cliente', conta], ['oportunidade', oportunidade], ['proposta', proposta]]) {
    writeFileSync(join(SAIDA, `${modo}.json`), JSON.stringify(contexto(modo, id), null, 1));
    console.log(`contexto ${modo} gravado`);
}

// Dados dos LWC das páginas (Conta 360, Oportunidade, Margem da proposta e Painel).
function chamar(expr) {
    const ficheiro = '/tmp/rch_contexto.apex';
    writeFileSync(ficheiro, `Object saida = ${expr};\nSystem.debug('@@INI@@' + JSON.serialize(saida, true) + '@@FIM@@');\n`);
    const out = execFileSync('sf', ['apex', 'run', '-o', ORG, '-f', ficheiro, '--json'], {
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'ignore']
    });
    return JSON.parse(/\|DEBUG\|@@INI@@(.*?)@@FIM@@/s.exec(JSON.parse(out).result.logs)[1]);
}
const LWC = join(SAIDA, '..', '..', '..');
for (const [componente, ficheiro, expr] of [
    ['recheioConta360', 'conta.json', `RecheioConta360Controller.obter('${conta}')`],
    ['recheioOportunidadeInsight', 'oportunidade.json', `RecheioOportunidadeController.obter('${oportunidade}')`],
    ['recheioPropostaMargem', 'proposta.json', `RecheioPropostaController.obter('${proposta}')`],
    ['recheioPainelComercial', 'registos.json', 'RecheioPainelController.registos()']
]) {
    const dir = join(LWC, componente, '__tests__', 'data');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, ficheiro), JSON.stringify(chamar(expr), null, 1));
    console.log(`dados ${componente} gravados`);
}
