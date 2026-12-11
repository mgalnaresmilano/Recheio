/**
 * Movimento partilhado pelos componentes Recheio: contagens animadas que respeitam
 * prefers-reduced-motion.
 */

export function reduzirMovimento() {
    return (
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
}

function agora() {
    return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
}

/**
 * Chama aoPasso(e) com e de 0 a 1 (ease-out cúbico) durante a duração.
 * Devolve a função que cancela a animação.
 */
export function animar(duracao, aoPasso) {
    if (reduzirMovimento() || typeof requestAnimationFrame !== 'function') {
        aoPasso(1);
        return () => {};
    }
    let raf;
    const inicio = agora();
    const passo = () => {
        const p = Math.min(1, (agora() - inicio) / duracao);
        aoPasso(1 - Math.pow(1 - p, 3));
        if (p < 1) {
            // eslint-disable-next-line @lwc/lwc/no-async-operation
            raf = requestAnimationFrame(passo);
        }
    };
    // eslint-disable-next-line @lwc/lwc/no-async-operation
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
}

/** Interpola entre dois valores numéricos (null mantém-se null). */
export function interpolar(de, para, e) {
    if (para === null || para === undefined) {
        return para;
    }
    const a = de === null || de === undefined ? 0 : Number(de);
    return a + (Number(para) - a) * e;
}
