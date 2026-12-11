// Ensaio dos agentes sem interface: corre o motor real (recheioAgenteMotor) com o contexto
// da org e executa as ações no RecheioAgenteController, como faria o LWC.
// Uso: node ensaio_agente.mjs <modo> <recordId|-> <passo> [passo ...]
//   passo: texto da pergunta; "!" confirma a ação pendente; "!<clave>" escolhe uma opção.
// O último registo criado por tipo fica em /tmp/rch_ultimo.json.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ORG = process.env.RCH_ORG || 'recheio';
const AQUI = dirname(fileURLToPath(import.meta.url));
const LWC = join(AQUI, '..', '..', 'force-app', 'main', 'default', 'lwc');
const TMP = '/tmp/rch_motor';
const ULTIMO = '/tmp/rch_ultimo.json';

const [modo, idArg, ...passos] = process.argv.slice(2);
if (!modo || !idArg) {
    console.error('Uso: node ensaio_agente.mjs <modo> <recordId|-> <passo> [...]');
    process.exit(2);
}
const recordId = idArg === '-' ? null : idArg;

mkdirSync(TMP, { recursive: true });
writeFileSync(
    join(TMP, 'formato.mjs'),
    readFileSync(join(LWC, 'recheioFormato', 'recheioFormato.js'), 'utf8').replace(
        "import TIME_ZONE from '@salesforce/i18n/timeZone';",
        `const TIME_ZONE = '${process.env.RCH_TZ || 'Europe/Lisbon'}';`
    )
);
writeFileSync(
    join(TMP, 'motor.mjs'),
    readFileSync(join(LWC, 'recheioAgenteMotor', 'recheioAgenteMotor.js'), 'utf8').replace("'c/recheioFormato'", "'./formato.mjs'")
);
const motor = await import(pathToFileURL(join(TMP, 'motor.mjs')).href);

function apex(corpo) {
    const ficheiro = join(TMP, 'chamada.apex');
    writeFileSync(ficheiro, `${corpo}\nSystem.debug('@@INI@@' + JSON.serialize(saida, true) + '@@FIM@@');\n`);
    const out = execFileSync('sf', ['apex', 'run', '-o', ORG, '-f', ficheiro, '--json'], {
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'ignore']
    });
    const res = JSON.parse(out).result;
    if (!res.success) {
        throw new Error(res.compileProblem || res.exceptionMessage || 'Apex falhou');
    }
    const m = /\|DEBUG\|@@INI@@(.*?)@@FIM@@/s.exec(res.logs);
    return JSON.parse(m[1]);
}

const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');
const lit = (v) => (v ? `'${v}'` : 'null');

const contexto = () => apex(`Object saida = RecheioAgenteController.contexto('${modo}', ${lit(recordId)});`);
const executar = (acao) =>
    apex(
        `String p = EncodingUtil.base64Decode('${b64(JSON.stringify(acao.parametros || {}))}').toString();\n` +
            `Object saida = RecheioAgenteController.executar('${modo}', ${lit(recordId)}, '${acao.id}', p);`
    );

function mostrarBlocos(blocos) {
    for (const b of blocos || []) {
        if (b.tipo === 'kpis') {
            console.log('   [kpis] ' + b.itens.map((k) => `${k.rotulo}: ${k.valor}`).join(' | '));
        } else if (b.tipo === 'tabela') {
            console.log('   [tabela] ' + b.colunas.map((c) => c.rotulo || c).join(' | '));
            b.linhas.slice(0, 12).forEach((l) => console.log('     · ' + (l.celulas || l).map((c) => `${c.texto}${c.tom ? `(${c.tom})` : ''}`).join(' | ')));
            if (b.linhas.length > 12) console.log(`     … +${b.linhas.length - 12}`);
        } else if (b.tipo === 'lista') {
            b.itens.forEach((i) => console.log(`   - ${i.titulo}${i.detalhe ? ` — ${i.detalhe}` : ''}`));
        }
    }
}

function mostrarRaciocinio(r) {
    (r.raciocinio || []).forEach((linha) => console.log(`   ~ ${linha}`));
    (r.pasos || []).forEach((p) => console.log(`   ${p.titulo} [${p.fonte}]${p.detalhe ? `\n       ${p.detalhe}` : ''}`));
}

function mostrarResposta(r) {
    console.log(`   ## ${r.titulo}`);
    mostrarRaciocinio(r);
    console.log('   ' + String(r.texto || '').replace(/\n/g, '\n   '));
    mostrarBlocos(r.blocos);
    (r.opcoes || []).forEach((o) => {
        console.log(`   [opção ${o.clave}] ${o.titulo} — ${o.descricao || ''} → ${o.acao && o.acao.id}`);
        (o.linhas || []).forEach((l) => console.log(`       · ${l.artigo} ${l.detalhe || `${l.antes} → ${l.depois}`}`));
        const cifras = o.cifras ? o.cifras.map((c) => c.texto) : [o.custoTexto, o.abaixoTexto];
        console.log(`       ${cifras.filter(Boolean).join(' | ')}`);
    });
    (r.ligacoes || []).forEach((l) => console.log(`   [ligação] ${l.rotulo} ${l.registoId}`));
    if (r.acao) {
        console.log(`   [ação] ${r.acao.id} «${r.acao.confirmar}» ${JSON.stringify(r.acao.parametros || {}).slice(0, 400)}`);
        mostrarRaciocinio(r.acao);
    }
    mostrarSeguintes(r.acao ? [] : r.seguintes);
}

function mostrarSeguintes(seguintes) {
    (seguintes || []).forEach((s) => console.log(`   [passo ${s.id}${s.recomendado ? ' *' : ''}] ${s.texto} — ${s.detalhe || ''}`));
}

let ctx = contexto();
console.log(`== ${motor.MODOS[modo].titulo} · ${motor.subtitulo(ctx, modo, 'Rui')}`);
console.log('   faixa: ' + motor.faixa(ctx, modo).map((f) => `${f.rotulo}: ${f.valor}`).join(' | '));
let ultima;
const criados = existsSync(ULTIMO) ? JSON.parse(readFileSync(ULTIMO, 'utf8')) : {};
let falhas = 0;

for (const passo of passos) {
    let acao;
    let intencao = passo.startsWith('!') ? undefined : motor.interpretar(passo, modo);
    if (passo.startsWith('!') || intencao.tipo === 'sim') {
        const clave = passo.startsWith('!') ? passo.slice(1) : '';
        acao = clave ? ((ultima && ultima.opcoes) || []).find((o) => o.clave === clave)?.acao : ultima && ultima.acao;
        if (!acao) {
            console.log(`!! sem ação pendente para «${passo}»`);
            falhas++;
            continue;
        }
        console.log(`\n» ${intencao ? passo : acao.confirmar}${clave ? ` · ${clave}` : ''}`);
        const r = executar(acao);
        const res = motor.resultadoAcao(acao, r, recordId);
        console.log(`   ${res.ok ? 'OK' : 'FALHOU'}: ${res.texto}`);
        mostrarBlocos(res.blocos);
        if (r.registoId) {
            console.log(`   registo ${r.registoTipo} ${r.registoId} ${r.registoNome || ''}`);
            criados[r.registoTipo] = r.registoId;
        }
        if (!res.ok) falhas++;
        const antes = ctx;
        if (r.contexto) ctx = r.contexto;
        if (res.ok && motor.seguimento) {
            const seg = motor.seguimento(acao, antes, ctx, modo);
            if (seg.texto) console.log('   ' + seg.texto.replace(/\n/g, '\n   '));
            mostrarBlocos(seg.blocos);
            mostrarSeguintes(seg.seguintes);
        }
        ultima = undefined;
        continue;
    }
    console.log(`\n» ${passo}`);
    ctx = contexto();
    console.log(`   intenção: ${intencao.tipo}`);
    ultima = motor.responder(intencao, ctx, modo);
    mostrarResposta(ultima);
}
writeFileSync(ULTIMO, JSON.stringify(criados, null, 2));
process.exit(falhas ? 1 : 0);
