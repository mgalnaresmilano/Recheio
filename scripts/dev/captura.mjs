// Capturas de ecrã de páginas Lightning da org da demo.
// Uso: node captura.mjs <saida_dir> <caminho1> [caminho2 ...]
//   caminho: /lightning/r/Account/001.../view, /lightning/page/home, ...
// A sessão vem de `sf org open --url-only`; o URL com o token nunca é impresso.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';

const ORG = process.env.RCH_ORG || 'recheio';
const CHROME = process.env.RCH_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const LARGURA = Number(process.env.RCH_LARGURA || 1600);
const ALTURA = Number(process.env.RCH_ALTURA || 1000);
const ESPERA = Number(process.env.RCH_ESPERA || 9000);

const [saida, ...caminhos] = process.argv.slice(2);
if (!saida || caminhos.length === 0) {
    console.error('Uso: node captura.mjs <saida_dir> <caminho> [...]');
    process.exit(2);
}
mkdirSync(saida, { recursive: true });

function urlSessao(caminho) {
    const out = execFileSync('sf', ['org', 'open', '-o', ORG, '--url-only', '-p', caminho, '--json'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore']
    });
    return JSON.parse(out).result.url;
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: [`--window-size=${LARGURA},${ALTURA}`, '--lang=pt-PT']
});
const erros = [];

async function preparar(p) {
    await p.setViewport({ width: LARGURA, height: ALTURA, deviceScaleFactor: 1 });
    p.on('pageerror', (e) => erros.push(String(e.message || e).slice(0, 300)));
    p.on('console', (m) => {
        if (m.type() === 'error') erros.push(m.text().slice(0, 300));
    });
    return p;
}

// O frontdoor redireciona entre domínios e o Chrome pode trocar o alvo da página.
async function paginaAtiva() {
    const ps = (await browser.pages()).filter((p) => !p.isClosed());
    return ps[ps.length - 1];
}

async function ir(page, url) {
    try {
        await page.goto(url, { waitUntil: 'networkidle2', timeout: 90000 });
    } catch (e) {
        if (!/detached|disposed|closed|ERR_ABORTED/.test(String(e.message))) throw e;
        await esperar(6000);
    }
    const atual = await paginaAtiva();
    if (atual !== page) {
        await preparar(atual);
    }
    return atual;
}

try {
    let page = await preparar(await browser.newPage());
    page = await ir(page, urlSessao(caminhos[0]));
    for (let i = 0; i < caminhos.length; i++) {
        const caminho = caminhos[i];
        if (i > 0) {
            const base = new URL(page.url()).origin;
            page = await ir(page, base + caminho);
        }
        await esperar(ESPERA);
        page = await paginaAtiva();
        const nome = `${String(i + 1).padStart(2, '0')}-${caminho.replace(/[^a-zA-Z0-9]+/g, '_').slice(1, 60)}.png`;
        await page.screenshot({ path: join(saida, nome), fullPage: process.env.RCH_PAGINA_INTEIRA === '1' });
        console.log(`captura ${join(saida, nome)}`);
    }
    if (erros.length) {
        console.log('erros na consola:');
        [...new Set(erros)].slice(0, 15).forEach((e) => console.log(`  ${e}`));
    }
} finally {
    await browser.close();
}
