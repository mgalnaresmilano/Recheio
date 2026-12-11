/**
 * Formatação partilhada pelos componentes Recheio (pt-PT, euros).
 */
import TIME_ZONE from '@salesforce/i18n/timeZone';

const LOCALE = 'pt-PT';
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const euroFmt = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 });
const euroInteiroFmt = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const numeroFmt = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });

function vazio(v) {
    return v === null || v === undefined || v === '' || Number.isNaN(Number(v));
}

/** 1 234,56 € */
export function euro(v) {
    return vazio(v) ? '—' : euroFmt.format(Number(v));
}

/** 1 235 € */
export function euroInteiro(v) {
    return vazio(v) ? '—' : euroInteiroFmt.format(Number(v));
}

/** 186 mil €, 1,2 M€ */
export function euroCurto(v) {
    if (vazio(v)) {
        return '—';
    }
    const n = Number(v);
    const abs = Math.abs(n);
    if (abs >= 1000000) {
        return `${(n / 1000000).toLocaleString(LOCALE, { maximumFractionDigits: 1 })} M€`;
    }
    if (abs >= 10000) {
        return `${Math.round(n / 1000).toLocaleString(LOCALE)} mil €`;
    }
    return euroInteiro(n);
}

/** 18,2 % (o valor já vem em pontos percentuais) */
export function pct(v, casas = 1) {
    return vazio(v) ? '—' : `${Number(v).toLocaleString(LOCALE, { minimumFractionDigits: casas, maximumFractionDigits: casas })} %`;
}

/** +4,0 % ou −4,0 % */
export function pctSinal(v, casas = 1) {
    if (vazio(v)) {
        return '—';
    }
    const n = Number(v);
    const sinal = n > 0 ? '+' : n < 0 ? '−' : '';
    return `${sinal}${Math.abs(n).toLocaleString(LOCALE, { minimumFractionDigits: casas, maximumFractionDigits: casas })} %`;
}

/** +1 234,56 € ou −1 234,56 € */
export function euroSinal(v) {
    if (vazio(v)) {
        return '—';
    }
    const n = Number(v);
    const sinal = n > 0 ? '+' : n < 0 ? '−' : '';
    return `${sinal}${euroFmt.format(Math.abs(n))}`;
}

export function numero(v) {
    return vazio(v) ? '—' : numeroFmt.format(Number(v));
}

/** Hoje, Amanhã, Ontem, Em 4 dias, Há 3 dias */
export function relativo(dias) {
    if (vazio(dias)) {
        return '';
    }
    const n = Number(dias);
    if (n === 0) {
        return 'Hoje';
    }
    if (n === 1) {
        return 'Amanhã';
    }
    if (n === -1) {
        return 'Ontem';
    }
    return n > 0 ? `Em ${n} dias` : `Há ${-n} dias`;
}

function paraData(v) {
    if (!v) {
        return null;
    }
    if (v instanceof Date) {
        return v;
    }
    const s = String(v);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T12:00:00`) : new Date(s);
}

/** 31/12/2026 */
export function data(v) {
    const d = paraData(v);
    return d ? d.toLocaleDateString(LOCALE, { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';
}

/** 31 dez */
export function dataCurta(v) {
    const d = paraData(v);
    return d ? `${d.getDate()} ${MESES[d.getMonth()]}` : '—';
}

/** dez 2025 */
export function mesAno(v) {
    const d = paraData(v);
    return d ? `${MESES[d.getMonth()]} ${d.getFullYear()}` : '—';
}

export function mesCurto(v) {
    const d = paraData(v);
    return d ? MESES[d.getMonth()] : '';
}

/** 09:00 */
export function hora(v) {
    const d = paraData(v);
    return d ? d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', timeZone: TIME_ZONE }) : '';
}

/** Classe do chip para um semáforo Verde/Amarelo/Vermelho. */
export function classeSemaforo(semaforo, base = 'rch-chip') {
    const mapa = { Verde: 'verde', Amarelo: 'amarelo', Vermelho: 'vermelho' };
    return `${base} ${base}--${mapa[semaforo] || 'cinza'}`;
}

export function mensagemErro(e) {
    if (!e) {
        return 'Erro desconhecido.';
    }
    if (Array.isArray(e.body)) {
        return e.body.map((x) => x.message).join(' ');
    }
    return (e.body && e.body.message) || e.message || String(e);
}
