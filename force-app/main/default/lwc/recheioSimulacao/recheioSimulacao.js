/**
 * Simulação determinista para o detalhe dos 360 da demo: a mesma semente (o Id do registo)
 * dá sempre os mesmos números, por isso o detalhe não muda entre recargas nem entre ensaios.
 */

const DIA_MS = 86400000;

function hash(texto) {
    let h = 2166136261;
    for (let i = 0; i < texto.length; i++) {
        h ^= texto.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

/** Gerador pseudo-aleatório (mulberry32) com valores em [0, 1). */
export function gerador(semente) {
    let a = hash(String(semente));
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function entre(rnd, min, max) {
    return min + (max - min) * rnd();
}

export function inteiro(rnd, min, max) {
    return Math.floor(entre(rnd, min, max + 1));
}

export function arred(v, casas = 2) {
    const f = 10 ** casas;
    return Math.round(Number(v) * f) / f;
}

export function soma(lista, fn = (x) => x) {
    return lista.reduce((s, x) => s + (Number(fn(x)) || 0), 0);
}

/** Reparte um total pelos pesos; o último absorve o arredondamento para fechar no total. */
export function repartir(total, pesos, casas = 2) {
    const t = soma(pesos) || 1;
    let acumulado = 0;
    return pesos.map((p, i) => {
        if (i === pesos.length - 1) {
            return arred(total - acumulado, casas);
        }
        const v = arred((total * p) / t, casas);
        acumulado += v;
        return v;
    });
}

/** Desvios com média ponderada zero: variar à volta de um valor real sem mudar o total. */
export function desvios(rnd, pesos, amplitude) {
    const d = pesos.map(() => entre(rnd, -amplitude, amplitude));
    const t = soma(pesos) || 1;
    const media = d.reduce((s, x, i) => s + x * pesos[i], 0) / t;
    return d.map((x) => x - media);
}

export function paraData(v) {
    if (!v) {
        return null;
    }
    if (v instanceof Date) {
        return new Date(v.getTime());
    }
    const s = String(v);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T12:00:00`) : new Date(s);
}

export function somarDias(v, n) {
    const d = paraData(v);
    d.setDate(d.getDate() + n);
    return d;
}

export function diasEntre(a, b) {
    const da = paraData(a);
    const db = paraData(b);
    da.setHours(12, 0, 0, 0);
    db.setHours(12, 0, 0, 0);
    return Math.round((db - da) / DIA_MS);
}

/** 2026-12-08 */
export function isoDia(v) {
    const d = paraData(v);
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${m}-${dia}`;
}
