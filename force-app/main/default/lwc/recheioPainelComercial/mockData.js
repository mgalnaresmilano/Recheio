// Dados de demonstração. Artigos, custos e PVP vêm dos ficheiros do cliente (novembro);
// clientes, propostas, agenda e valores comerciais são fictícios.

export const MESES = ['Dez', 'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov'];
export const MESES_LONGOS = [
    'dezembro de 2025', 'janeiro de 2026', 'fevereiro de 2026', 'março de 2026',
    'abril de 2026', 'maio de 2026', 'junho de 2026', 'julho de 2026',
    'agosto de 2026', 'setembro de 2026', 'outubro de 2026', 'novembro de 2026'
];
export const DIAS_MES = [31, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30];
// Novembro acumulado até hoje; noutro mês (ensaio antecipado ou tardio) assume o mês completo.
export const DIA_ATUAL = (() => {
    const hoje = new Date();
    return hoje.getMonth() === 10 ? Math.min(hoje.getDate(), DIAS_MES[11]) : DIAS_MES[11];
})();
export const LIMITE_DESCONTO = 10;

// Faturação e objetivo em k€. Novembro é acumulado até ao dia 25.
export const SERIES = {
    cc: {
        faturacao: [298, 262, 248, 271, 286, 305, 331, 352, 318, 297, 289, 268],
        objetivo: [300, 270, 260, 280, 290, 310, 330, 350, 320, 300, 300, 330],
        compradores: [63, 58, 57, 59, 60, 62, 64, 66, 61, 60, 59, 61],
        enviadas: [9, 15, 13, 10, 9, 10, 11, 9, 6, 10, 12, 11],
        adjudicadas: [4, 6, 5, 4, 4, 4, 5, 4, 2, 4, 5, 5],
        perdidas: [4, 7, 6, 5, 4, 5, 5, 4, 3, 5, 7, 6],
        margem: [20.8, 19.6, 19.9, 20.3, 20.5, 20.2, 20.0, 20.4, 20.9, 19.8, 19.1, 19.4],
        desconto: [4.9, 5.8, 5.6, 5.3, 5.1, 5.2, 5.3, 5.0, 4.8, 5.5, 6.1, 5.9],
        ciclo: [6.8, 6.1, 5.4, 4.6, 4.0, 3.5, 3.1, 2.8, 2.6, 2.4, 2.2, 2.1],
        cardex: [3, 2, 4, 3, 2, 3, 2, 3, 4, 3, 5, 4]
    },
    mc: {
        faturacao: [214, 176, 169, 188, 197, 211, 236, 251, 228, 205, 199, 183],
        objetivo: [210, 180, 175, 190, 200, 210, 230, 245, 225, 210, 205, 215],
        compradores: [34, 31, 30, 32, 32, 33, 35, 36, 33, 33, 32, 33],
        enviadas: [5, 12, 10, 6, 5, 6, 6, 5, 3, 6, 7, 7],
        adjudicadas: [2, 4, 3, 2, 2, 2, 2, 2, 1, 2, 2, 3],
        perdidas: [3, 6, 5, 3, 3, 3, 3, 3, 2, 3, 4, 4],
        margem: [18.6, 16.9, 17.2, 17.8, 18.1, 18.0, 17.9, 18.2, 18.6, 17.6, 17.0, 17.3],
        desconto: [6.9, 8.4, 8.2, 7.6, 7.3, 7.2, 7.1, 7.0, 6.8, 7.7, 8.3, 8.1],
        ciclo: [8.9, 8.2, 7.4, 6.5, 5.6, 4.9, 4.3, 3.9, 3.6, 3.3, 3.0, 2.9],
        cardex: [1, 2, 1, 2, 1, 1, 2, 1, 2, 2, 2, 2]
    }
};

export const CARTEIRA = { cc: 74, mc: 38 };
export const COMPRADORES_PERIODO = {
    cc: { mes: 61, trimestre: 67, ano: 72 },
    mc: { mes: 33, trimestre: 36, ano: 37 }
};
export const RISCO_MES_ANTERIOR = { cc: 4, mc: 1 };
export const CRESCIMENTO_ANUAL = { cc: 1.064, mc: 1.081 };

// Zonas do território (posição no mapa esquemático, viewBox 480 x 260). fat e obj em k€ do mês.
export const ZONAS = [
    { id: 'sintra', nome: 'Sintra', x: 128, y: 70, cc: { clientes: 9, fat: 28, obj: 50 }, mc: { clientes: 5, fat: 22, obj: 36 } },
    { id: 'amadora', nome: 'Amadora', x: 300, y: 70, cc: { clientes: 14, fat: 46, obj: 52 }, mc: { clientes: 5, fat: 22, obj: 25 } },
    { id: 'cascais', nome: 'Cascais', x: 96, y: 180, cc: { clientes: 11, fat: 41, obj: 58 }, mc: { clientes: 9, fat: 47, obj: 52 } },
    { id: 'oeiras', nome: 'Oeiras', x: 204, y: 170, cc: { clientes: 18, fat: 71, obj: 74 }, mc: { clientes: 7, fat: 34, obj: 38 } },
    { id: 'lisboa', nome: 'Lisboa', x: 392, y: 132, cc: { clientes: 22, fat: 82, obj: 96 }, mc: { clientes: 12, fat: 58, obj: 64 } }
];
export const LOJA = { nome: 'Loja Alfragide', x: 262, y: 128 };

export const AGENDA = [
    { id: 'ag1', hora: '08:30', fim: '09:15', tipo: 'visita', titulo: 'Padaria Pão Quente Amadora', local: 'Amadora', objetivo: 'Encomenda de Natal · proposta v2 em negociação', estado: 'concluida', clienteId: 'c13' },
    { id: 'ag2', hora: '10:00', fim: '10:45', tipo: 'visita', titulo: 'Café Estrela de Alfragide', local: 'Alfragide', objetivo: 'Amostras Masterchef · seguimento da proposta enviada', estado: 'concluida', clienteId: 'c8' },
    { id: 'ag3', hora: '11:00', fim: '12:00', tipo: 'visita', titulo: 'Grupo Sabores do Tejo, Lda.', local: 'Cais do Sodré, Lisboa', objetivo: 'Renovar o Cardex (expira em 30 dias) · 3 restaurantes', estado: 'proxima', clienteId: 'c1' },
    { id: 'ag4', hora: '14:30', fim: '14:45', tipo: 'chamada', titulo: 'Tasca do Zé Manel', local: 'Telefone', objetivo: 'Explicar o desconto em aprovação (PRO-2026-0139)', estado: 'planeada', clienteId: 'c9' },
    { id: 'ag5', hora: '16:00', fim: '17:00', tipo: 'visita', titulo: 'Bistrô Jardim Novo', local: 'Paço de Arcos, Oeiras', objetivo: 'Primeira visita · lead do portal "Torne-se cliente"', estado: 'planeada', clienteId: 'c21' },
    { id: 'ag6', hora: '17:30', fim: '18:00', tipo: 'reuniao', titulo: 'Revisão semanal com a Comercial', local: 'Microsoft Teams', objetivo: 'Ana Ribeiro · aprovações e concursos', estado: 'planeada' }
];

// fat90 em k€ (últimos 90 dias); variacao em % face aos 90 dias anteriores; ultimaCompra em dias.
export const CLIENTES = [
    { id: 'c1', nome: 'Grupo Sabores do Tejo, Lda.', zona: 'lisboa', canal: 'cc', segmento: 'Restauração · 3 lojas', fat90: 46.2, variacao: -4, ultimaCompra: 2, cardexDias: 30, contacto: 'Marta Sousa', maisComprados: 'Bacalhau postas Masterchef, Azeite Fio Dourado e Queijo Mozzarella Arla Pro' },
    { id: 'c2', nome: 'Hotel Baía Azul Cascais', zona: 'cascais', canal: 'mc', segmento: 'Hotelaria', fat90: 102.4, variacao: 12, ultimaCompra: 1, cardexDias: null, contacto: 'João Pinto', maisComprados: 'Congelados, Lacticínios e Detergentes Masterchef' },
    { id: 'c3', nome: 'Grupo Hotéis Atlântida', zona: 'lisboa', canal: 'mc', segmento: 'Hotelaria · 4 hotéis', fat90: 171.0, variacao: 3, ultimaCompra: 1, cardexDias: 21, contacto: 'Rita Almeida', maisComprados: 'Congelados, Peixe e Mercearia' },
    { id: 'c4', nome: 'Catering Atlântico', zona: 'oeiras', canal: 'mc', segmento: 'Catering', fat90: 61.8, variacao: -8, ultimaCompra: 4, cardexDias: 52, contacto: 'Paulo Ferreira', maisComprados: 'Congelados e Mercearia' },
    { id: 'c5', nome: 'Marisqueira Maré Alta', zona: 'cascais', canal: 'cc', segmento: 'Restaurante', fat90: 10.3, variacao: -27, ultimaCompra: 12, cardexDias: 9, contacto: 'Carlos Mendes', maisComprados: 'Peixe congelado e Garrafeira' },
    { id: 'c6', nome: 'Restaurante Flor de Sal', zona: 'oeiras', canal: 'cc', segmento: 'Restaurante', fat90: 14.5, variacao: -31, ultimaCompra: 19, cardexDias: 18, contacto: 'Inês Carvalho', maisComprados: 'Mercearia e Lacticínios' },
    { id: 'c7', nome: 'Lar Residencial Bem-Estar', zona: 'sintra', canal: 'mc', segmento: 'Instituição', fat90: 52.9, variacao: -22, ultimaCompra: 6, cardexDias: 26, contacto: 'Teresa Lopes', maisComprados: 'Mercearia, Lacticínios e Higiene' },
    { id: 'c8', nome: 'Café Estrela de Alfragide', zona: 'amadora', canal: 'cc', segmento: 'Café', fat90: 3.6, variacao: 5, ultimaCompra: 3, cardexDias: 27, contacto: 'Luís Martins', maisComprados: 'Bebidas e Pastelaria' },
    { id: 'c9', nome: 'Tasca do Zé Manel', zona: 'lisboa', canal: 'cc', segmento: 'Restaurante', fat90: 9.7, variacao: -12, ultimaCompra: 5, cardexDias: null, contacto: 'José Manuel Costa', maisComprados: 'Mercearia e Garrafeira' },
    { id: 'c10', nome: 'Pastelaria Doce Lisboa', zona: 'lisboa', canal: 'cc', segmento: 'Pastelaria', fat90: 13.1, variacao: 9, ultimaCompra: 1, cardexDias: 64, contacto: 'Sofia Ramos', maisComprados: 'Farinhas, Natas e Açúcar' },
    { id: 'c11', nome: 'Churrasqueira Brasa Viva', zona: 'sintra', canal: 'cc', segmento: 'Restaurante', fat90: 4.1, variacao: -46, ultimaCompra: 41, cardexDias: null, contacto: 'Ricardo Gomes', maisComprados: 'Carne congelada e Bebidas' },
    { id: 'c12', nome: 'Bar Esplanada Docas', zona: 'lisboa', canal: 'cc', segmento: 'Bar', fat90: 5.7, variacao: -24, ultimaCompra: 9, cardexDias: null, contacto: 'Nuno Teixeira', maisComprados: 'Cervejas e Garrafeira' },
    { id: 'c13', nome: 'Padaria Pão Quente Amadora', zona: 'amadora', canal: 'cc', segmento: 'Padaria', fat90: 7.2, variacao: 2, ultimaCompra: 0, cardexDias: null, contacto: 'Fernanda Rocha', maisComprados: 'Farinhas e Fermentos Masterchef' },
    { id: 'c14', nome: 'Snack-Bar Rossio Express', zona: 'lisboa', canal: 'cc', segmento: 'Snack-bar', fat90: 4.6, variacao: 15, ultimaCompra: 2, cardexDias: null, contacto: 'Bruno Silva', maisComprados: 'Charcutaria e Bebidas' },
    { id: 'c15', nome: 'Cantinas Escolares Vale Verde', zona: 'sintra', canal: 'mc', segmento: 'Instituição', fat90: 89.0, variacao: -3, ultimaCompra: 2, cardexDias: null, contacto: 'Helena Duarte', maisComprados: 'Mercearia e Congelados' },
    { id: 'c16', nome: 'Residência Sénior Jardim do Tejo', zona: 'oeiras', canal: 'mc', segmento: 'Instituição', fat90: 41.0, variacao: 6, ultimaCompra: 3, cardexDias: null, contacto: 'Miguel Antunes', maisComprados: 'Lacticínios e Mercearia' },
    { id: 'c17', nome: 'Hamburgueria Bairro Alto', zona: 'lisboa', canal: 'cc', segmento: 'Restaurante', fat90: 11.9, variacao: 4, ultimaCompra: 2, cardexDias: null, contacto: 'Tiago Correia', maisComprados: 'Carne, Queijo Cheddar e Molhos' },
    { id: 'c18', nome: 'Gelataria Costa Azul', zona: 'cascais', canal: 'cc', segmento: 'Gelataria · sazonal', fat90: 4.9, variacao: -35, ultimaCompra: 33, cardexDias: null, contacto: 'Ana Paula Reis', maisComprados: 'Natas, Açúcar e Frutos secos' },
    { id: 'c19', nome: 'Pizzaria Forno de Lenha', zona: 'oeiras', canal: 'cc', segmento: 'Restaurante', fat90: 8.3, variacao: 1, ultimaCompra: 4, cardexDias: null, contacto: 'Marco Oliveira', maisComprados: 'Farinha, Mozzarella e Tomate' },
    { id: 'c20', nome: 'Mercearia Bairro Novo', zona: 'amadora', canal: 'cc', segmento: 'Retalho', fat90: 6.1, variacao: -29, ultimaCompra: 15, cardexDias: null, contacto: 'Graça Nunes', maisComprados: 'Mercearia e Bebidas' },
    { id: 'c21', nome: 'Bistrô Jardim Novo', zona: 'oeiras', canal: 'cc', segmento: 'Prospecto · lead do portal', fat90: 0, variacao: null, ultimaCompra: null, cardexDias: null, contacto: 'Diana Faria', prospecto: true, maisComprados: '' }
];

// valor em k€ por ano (estimativa da proposta).
export const PROPOSTAS = [
    { numero: 'PRO-2026-0151', cliente: 'Hostel Sete Colinas', canal: 'mc', versao: 1, linhas: 205, valor: 188.0, margem: 19.9, desconto: 5.5, estado: 'Rascunho', atualizada: 'Hoje, 17:40', ordem: 100, alerta: 'Cliente novo · validação de NIF e crédito pendente', alertaTipo: 'info' },
    { numero: 'PRO-2026-0150', cliente: 'Concurso Grupo Hospitalar Vale do Sol', canal: 'mc', versao: 1, linhas: 1240, valor: 1120.0, margem: 14.8, desconto: 9.6, estado: 'Rascunho', atualizada: 'Hoje, 16:05', ordem: 99, alerta: 'Excede o limite de 1000 linhas por proposta', alertaTipo: 'aviso' },
    { numero: 'PRO-2026-0149', cliente: 'Snack-Bar Rossio Express', clienteId: 'c14', canal: 'cc', versao: 1, linhas: 26, valor: 18.4, margem: 21.9, desconto: 3.1, estado: 'Rascunho', atualizada: 'Hoje, 10:12', ordem: 98 },
    { numero: 'PRO-2026-0142', cliente: 'Grupo Restauração Ribeira, Lda.', canal: 'cc', versao: 2, linhas: 96, valor: 154.2, margem: 15.9, desconto: 6.1, estado: 'Em aprovação', atualizada: 'Hoje, 18:20', ordem: 97, alerta: '4 linhas abaixo do custo · envio bloqueado', alertaTipo: 'bloqueio', fechoSemana: true },
    { numero: 'PRO-2026-0147', cliente: 'Churrasqueira Brasa Viva', clienteId: 'c11', canal: 'cc', versao: 1, linhas: 44, valor: 36.9, margem: 18.2, desconto: 5.4, estado: 'Rascunho', atualizada: 'Ontem, 18:30', ordem: 96, alerta: 'Cliente sem compras há 41 dias', alertaTipo: 'aviso' },
    { numero: 'PRO-2026-0146', cliente: 'Restaurante Sol Nascente', canal: 'cc', versao: 1, linhas: 58, valor: 41.2, margem: 17.6, desconto: 6.2, estado: 'Rascunho', atualizada: 'Ontem, 11:45', ordem: 95 },
    { numero: 'PRO-2026-0139', cliente: 'Tasca do Zé Manel', clienteId: 'c9', canal: 'cc', versao: 1, linhas: 48, valor: 38.9, margem: 13.7, desconto: 9.8, estado: 'Em aprovação', atualizada: 'Ontem, 15:10', ordem: 94, alerta: 'Margem abaixo de 14% · aguarda a Comercial há 26 h', alertaTipo: 'bloqueio', fechoSemana: true },
    { numero: 'PRO-2026-0136', cliente: 'Pizzaria Forno de Lenha', clienteId: 'c19', canal: 'cc', versao: 2, linhas: 41, valor: 33.1, margem: 16.6, desconto: 7.8, estado: 'Aprovada', atualizada: 'Hoje, 09:30', ordem: 93, alerta: 'Aprovada por Ana Ribeiro · pronta a enviar', alertaTipo: 'info', fechoSemana: true },
    { numero: 'PRO-2026-0138', cliente: 'Grupo Hotéis Atlântida', clienteId: 'c3', canal: 'mc', versao: 3, linhas: 518, valor: 690.5, margem: 15.2, desconto: 8.4, estado: 'Em aprovação', atualizada: '23/11', ordem: 92, alerta: 'Congelados abaixo do limiar de 17%', alertaTipo: 'aviso' },
    { numero: 'PRO-2026-0141', cliente: 'Hotel Baía Azul Cascais', clienteId: 'c2', canal: 'mc', versao: 1, linhas: 342, valor: 412.8, margem: 19.4, desconto: 5.2, estado: 'Enviada', atualizada: 'Hoje, 11:05', ordem: 91, fechoSemana: true },
    { numero: 'PRO-2026-0135', cliente: 'Hamburgueria Bairro Alto', clienteId: 'c17', canal: 'cc', versao: 1, linhas: 55, valor: 47.8, margem: 18.8, desconto: 4.9, estado: 'Enviada', atualizada: '23/11', ordem: 90 },
    { numero: 'PRO-2026-0133', cliente: 'Pastelaria Doce Lisboa', clienteId: 'c10', canal: 'cc', versao: 1, linhas: 64, valor: 52.3, margem: 20.4, desconto: 4.1, estado: 'Enviada', atualizada: '22/11', ordem: 89 },
    { numero: 'PRO-2026-0131', cliente: 'Catering Atlântico', clienteId: 'c4', canal: 'mc', versao: 1, linhas: 276, valor: 248.3, margem: 17.4, desconto: 6.0, estado: 'Enviada', atualizada: '20/11', ordem: 88, fechoSemana: true },
    { numero: 'PRO-2026-0130', cliente: 'Café Estrela de Alfragide', clienteId: 'c8', canal: 'cc', versao: 1, linhas: 22, valor: 14.2, margem: 24.1, desconto: 1.8, estado: 'Enviada', atualizada: '19/11', ordem: 87 },
    { numero: 'PRO-2026-0134', cliente: 'Marisqueira Maré Alta', clienteId: 'c5', canal: 'cc', versao: 2, linhas: 37, valor: 41.3, margem: 17.1, desconto: 6.9, estado: 'Em negociação', atualizada: '21/11', ordem: 86, alerta: 'Cliente pediu melhor preço em 3 linhas', alertaTipo: 'info' },
    { numero: 'PRO-2026-0132', cliente: 'Residência Sénior Jardim do Tejo', clienteId: 'c16', canal: 'mc', versao: 2, linhas: 188, valor: 164.0, margem: 16.3, desconto: 7.7, estado: 'Em negociação', atualizada: '21/11', ordem: 85 },
    { numero: 'PRO-2026-0128', cliente: 'Bar Esplanada Docas', clienteId: 'c12', canal: 'cc', versao: 3, linhas: 31, valor: 22.7, margem: 15.4, desconto: 8.8, estado: 'Em negociação', atualizada: '18/11', ordem: 84 },
    { numero: 'PRO-2026-0126', cliente: 'Cantinas Escolares Vale Verde', clienteId: 'c15', canal: 'mc', versao: 2, linhas: 410, valor: 356.0, margem: 14.6, desconto: 9.3, estado: 'Em negociação', atualizada: '17/11', ordem: 83 },
    { numero: 'PRO-2026-0124', cliente: 'Padaria Pão Quente Amadora', clienteId: 'c13', canal: 'cc', versao: 2, linhas: 49, valor: 28.6, margem: 18.9, desconto: 5.0, estado: 'Em negociação', atualizada: '15/11', ordem: 82 },
    { numero: 'PRO-2026-0127', cliente: 'Tasca Velha do Mercado', canal: 'cc', versao: 1, linhas: 37, valor: 29.7, margem: 22.3, desconto: 2.9, estado: 'Adjudicada', atualizada: '18/11', ordem: 81, alerta: 'Cardex ativado em SAP/POS', alertaTipo: 'info' },
    { numero: 'PRO-2026-0125', cliente: 'Hotel Quinta das Oliveiras', canal: 'mc', versao: 2, linhas: 296, valor: 271.0, margem: 18.1, desconto: 6.4, estado: 'Adjudicada', atualizada: '16/11', ordem: 80 },
    { numero: 'PRO-2026-0123', cliente: 'Mercearia Bairro Novo', clienteId: 'c20', canal: 'cc', versao: 1, linhas: 130, valor: 96.5, margem: 12.6, desconto: 10.9, estado: 'Perdida', atualizada: '14/11', ordem: 79, alerta: 'Motivo: preço (concorrência)', alertaTipo: 'aviso' },
    { numero: 'PRO-2026-0121', cliente: 'Catering Eventos Tejo', canal: 'mc', versao: 1, linhas: 154, valor: 132.0, margem: 13.4, desconto: 11.2, estado: 'Perdida', atualizada: '12/11', ordem: 78, alerta: 'Motivo: prazo de entrega', alertaTipo: 'aviso' },
    { numero: 'PRO-2026-0119', cliente: 'Restaurante Mar à Vista', canal: 'cc', versao: 1, linhas: 28, valor: 19.8, margem: 21.0, desconto: 3.6, estado: 'Adjudicada', atualizada: '10/11', ordem: 77 }
];

export const CARDEX = [
    { id: 'cx2', clienteId: 'c5', cliente: 'Marisqueira Maré Alta', canal: 'cc', dias: 9, valor: 41.3, artigos: 37, estado: 'Em negociação · PRO-2026-0134' },
    { id: 'cx3', clienteId: 'c6', cliente: 'Restaurante Flor de Sal', canal: 'cc', dias: 18, valor: 58.0, artigos: 61, estado: null },
    { id: 'cx4', clienteId: 'c3', cliente: 'Grupo Hotéis Atlântida', canal: 'mc', dias: 21, valor: 690.5, artigos: 518, estado: 'Em aprovação · PRO-2026-0138' },
    { id: 'cx5', clienteId: 'c7', cliente: 'Lar Residencial Bem-Estar', canal: 'mc', dias: 26, valor: 212.0, artigos: 240, estado: null },
    { id: 'cx6', clienteId: 'c8', cliente: 'Café Estrela de Alfragide', canal: 'cc', dias: 27, valor: 14.2, artigos: 22, estado: 'Proposta enviada · PRO-2026-0130' },
    { id: 'cx1', clienteId: 'c1', cliente: 'Grupo Sabores do Tejo, Lda.', canal: 'cc', dias: 30, valor: 186.4, artigos: 100, estado: null },
    { id: 'cx7', clienteId: 'c4', cliente: 'Catering Atlântico', canal: 'mc', dias: 52, valor: 248.3, artigos: 276, estado: 'Proposta enviada · PRO-2026-0131' },
    { id: 'cx8', clienteId: 'c10', cliente: 'Pastelaria Doce Lisboa', canal: 'cc', dias: 64, valor: 52.3, artigos: 64, estado: 'Proposta enviada · PRO-2026-0133' }
];

export const ACOES = [
    { id: 'a1', prioridade: 'alta', icone: 'utility:clock', titulo: 'Cardex do Grupo Sabores do Tejo expira em 30 dias', descricao: '3 restaurantes · 186 k€/ano · ainda sem proposta de renovação', cta: 'Preparar renovação', efeito: 'renovar', alvo: 'cx1' },
    { id: 'a2', prioridade: 'alta', icone: 'utility:lock', titulo: 'PRO-2026-0142 bloqueada: 4 linhas abaixo do custo', descricao: 'Ex.: Bacalhau postas Masterchef 3 kg a 46,96 € (custo 47,10 €)', cta: 'Rever linhas', efeito: 'abrirProposta', alvo: 'PRO-2026-0142' },
    { id: 'a3', prioridade: 'alta', icone: 'utility:approval', titulo: 'Aprovação pendente há 26 h', descricao: 'PRO-2026-0139 · Tasca do Zé Manel · Ana Ribeiro (Comercial)', cta: 'Lembrar a Comercial', efeito: 'lembrar', alvo: 'PRO-2026-0139' },
    { id: 'a4', prioridade: 'media', icone: 'utility:send', titulo: 'PRO-2026-0136 aprovada e pronta a enviar', descricao: 'Pizzaria Forno de Lenha · modelo de PDF Recheio', cta: 'Enviar ao cliente', efeito: 'enviar', alvo: 'PRO-2026-0136' },
    { id: 'a5', prioridade: 'media', icone: 'utility:warning', titulo: '2 clientes sem compras há mais de 30 dias', descricao: 'Churrasqueira Brasa Viva (41 dias) e Gelataria Costa Azul (33 dias)', cta: 'Ver clientes', efeito: 'verRisco' },
    { id: 'a6', prioridade: 'media', icone: 'utility:filterList', titulo: 'Concurso Vale do Sol com 1240 artigos', descricao: 'Acima do limite de 1000 linhas por proposta', cta: 'Dividir por categoria', efeito: 'dividir', alvo: 'PRO-2026-0150' },
    { id: 'a7', prioridade: 'baixa', icone: 'utility:replace', titulo: '5 artigos descontinuados em Cardex ativos', descricao: 'Ex.: 955135 Azeitona preta oxidada Masterchef → 664614', cta: 'Ver substitutos', efeito: 'descontinuados' },
    { id: 'a8', prioridade: 'baixa', icone: 'utility:announcement', titulo: 'Promoção "Bons Negócios" termina em 3 dias', descricao: '12 linhas afetadas em 4 propostas abertas', cta: 'Avisar clientes', efeito: 'avisar' }
];

export const FEED_INICIAL = [
    { id: 'f1', hora: 'Hoje, 18:20', icone: 'utility:approval', tipo: 'aprovacao', texto: 'Submeteu a PRO-2026-0142 (v2) para aprovação' },
    { id: 'f2', hora: 'Hoje, 11:05', icone: 'utility:email', tipo: 'envio', texto: 'PDF enviado ao Hotel Baía Azul Cascais · modelo Masterchef' },
    { id: 'f3', hora: 'Hoje, 10:41', icone: 'utility:checkin', tipo: 'visita', texto: 'Check-in no Café Estrela de Alfragide' },
    { id: 'f4', hora: 'Hoje, 09:30', icone: 'utility:approval', tipo: 'aprovacao', texto: 'Ana Ribeiro aprovou a PRO-2026-0136 · "Volume compensa"' },
    { id: 'f5', hora: 'Ontem, 19:10', icone: 'utility:sync', tipo: 'sistema', texto: 'Cardex ativado em SAP/POS · Tasca Velha do Mercado' }
];

export const EVENTOS_AO_VIVO = [
    { icone: 'utility:email', tipo: 'envio', texto: 'O Hotel Baía Azul Cascais abriu a proposta PRO-2026-0141' },
    { icone: 'utility:approval', tipo: 'aprovacao', texto: 'Ana Ribeiro aprovou a PRO-2026-0139 · "Cliente estratégico"', efeito: { numero: 'PRO-2026-0139', estado: 'Aprovada' }, toast: true },
    { icone: 'utility:cart', tipo: 'pedido', texto: 'Novo pedido no portal B2B: Pastelaria Doce Lisboa · 1,2 k€' },
    { icone: 'utility:like', tipo: 'ganho', texto: 'O Catering Atlântico aceitou a PRO-2026-0131', efeito: { numero: 'PRO-2026-0131', estado: 'Adjudicada' }, toast: true },
    { icone: 'utility:sync', tipo: 'sistema', texto: 'Custos atualizados em SAP: 37 artigos de Mercearia' }
];

// Markup s/ custo das linhas em propostas ativas; volume em k€.
export const CATEGORIAS = {
    cc: [
        { nome: 'Bazar', margem: 43.0, volume: 62, desconto: 3.8 },
        { nome: 'Detergentes e Higiene', margem: 40.1, volume: 71, desconto: 4.6 },
        { nome: 'Mercearia', margem: 22.6, volume: 238, desconto: 5.9 },
        { nome: 'Queijos e Lacticínios', margem: 20.1, volume: 104, desconto: 6.2 },
        { nome: 'Perecíveis', margem: 19.0, volume: 92, desconto: 6.6 },
        { nome: 'Congelados', margem: 17.9, volume: 121, desconto: 7.1 },
        { nome: 'Garrafeira', margem: 16.8, volume: 88, desconto: 5.1 },
        { nome: 'Bebidas', margem: 15.7, volume: 76, desconto: 4.4 },
        { nome: 'Frutas e Legumes', margem: 12.9, volume: 41, desconto: 2.9 },
        { nome: 'Cervejas', margem: 9.6, volume: 54, desconto: 5.2 }
    ],
    mc: [
        { nome: 'Bazar', margem: 38.1, volume: 34, desconto: 4.6 },
        { nome: 'Detergentes e Higiene', margem: 36.2, volume: 88, desconto: 5.5 },
        { nome: 'Mercearia', margem: 19.7, volume: 812, desconto: 7.2 },
        { nome: 'Queijos e Lacticínios', margem: 17.6, volume: 402, desconto: 7.6 },
        { nome: 'Perecíveis', margem: 16.4, volume: 318, desconto: 8.1 },
        { nome: 'Congelados', margem: 15.1, volume: 824, desconto: 8.8 },
        { nome: 'Garrafeira', margem: 13.9, volume: 126, desconto: 6.4 },
        { nome: 'Bebidas', margem: 13.8, volume: 112, desconto: 5.4 },
        { nome: 'Frutas e Legumes', margem: 10.9, volume: 143, desconto: 3.6 },
        { nome: 'Cervejas', margem: 7.6, volume: 48, desconto: 6.8 }
    ]
};

export const PROMOCOES_A_TERMINAR = 3;
export const CUSTOS_ATUALIZADOS = 37;
export const TOTAL_DESCONTINUADOS = 141;
export const TOTAL_ABAIXO_CUSTO = 96;

export const LINHAS_DESTAQUE = ['874060', '542068', '872488', '908791', '868537', '842630', '865246', '915238'];

export const CATALOGO = [
    { sap: '874060', nome: 'BACALHAU POSTAS MASTERCHEF CG 3KG', grupo: 'Congelados', categoria: 'Peixe Congelado', pc: 47.1, pv: 55.61, iva: 6, umv: 'UN', obs: 'Disponibilidade total', substituto: '866283 · BAC POSTA TRAD 300/400 AMARRAS 6KG CONG', precoProposta: 46.96 },
    { sap: '908791', nome: 'MOSTARDA DONA SARAH 4,75', grupo: 'Mercearia', categoria: 'Molhos', pc: 5.63, pv: 7.99, iva: 23, umv: 'UN', obs: 'Disponibilidade total', substituto: '670152 · MOSTARDA MCHEF 5KG', precoProposta: 6.08 },
    { sap: '872488', nome: 'PIMENTÃO DOCE FUMADO CARMENCITA PACOTE 470 G', grupo: 'Mercearia', categoria: 'Especiarias', pc: 5.42, pv: 6.99, iva: 23, umv: 'UN', obs: 'Disponibilidade total', precoProposta: 5.49 },
    { sap: '868537', nome: 'CARIL CARMENCITA 410 G', grupo: 'Mercearia', categoria: 'Especiarias', pc: 4.43, pv: 5.99, iva: 23, umv: 'UN', obs: 'Disponibilidade total', substituto: '101473 · CARIL MADRAS JANOTA PAC 1KG', precoProposta: 5.19 },
    { sap: '915238', nome: 'DETERGENTE LOIÇA MANUAL MASTERCHEF 10 LT', grupo: 'Detergentes e Higiene', categoria: 'Detergente Loiça', pc: 5.14, pv: 9.26, iva: 23, umv: 'UN', obs: 'Sortido nas 3 plataformas', precoProposta: 8.02 },
    { sap: '952906', nome: 'VINAGRE DE ARROZ KIKKOMAN 300ML', grupo: 'Mercearia', categoria: 'Vinagres', pc: 2.995, pv: 3.99, iva: 23, umv: 'UN', obs: 'Disponibilidade total', precoProposta: 3.56 },
    { sap: '842630', nome: 'AZEITE FIO DOURADO 5 LT', grupo: 'Mercearia', categoria: 'Azeites', pc: 19.9, pv: 20.99, iva: 6, umv: 'UN', obs: 'Disponibilidade total', substituto: '709488 · AZEITE OLIVEIRA SERRA 5L', precoProposta: 20.99 },
    { sap: '879894', nome: 'AÇÚCAR BRANCO AMANHECER PAPEL 1 KG', grupo: 'Mercearia', categoria: 'Açúcar', pc: 0.73, pv: 0.8, iva: 23, umv: 'CX', obs: 'Disponibilidade total', substituto: '905342 · ACUCAR AMANH BCO PLA KG', precoProposta: 0.8 },
    { sap: '542068', nome: 'LEITE CONDENSADO COZIDO NESTLÉ 397 GR', grupo: 'Mercearia', categoria: 'Sobremesas', pc: 2.55, pv: 2.17, iva: 6, umv: 'CX', obs: 'Só disponível no Porto', precoProposta: 2.17 },
    { sap: '842060', nome: 'QUEIJO CHEDDAR VILLAS FATIAS KG', grupo: 'Queijos e Lacticínios', categoria: 'Queijo Cheddar', pc: 6.03, pv: 7.41, iva: 6, umv: 'UN', obs: 'Disponibilidade total', precoProposta: 7.1 },
    { sap: '908789', nome: 'KETCHUP DONA SARAH 5 LT', grupo: 'Mercearia', categoria: 'Molhos', pc: 7.0, pv: 9.99, iva: 23, umv: 'UN', obs: 'Disponibilidade total', substituto: '980506 · KETCHUP HEINZ 5 LT BALDE', precoProposta: 9.99 },
    { sap: '865246', nome: 'QUEIJO MOZZARELLA ARLA PRO FIOS RALADO 2 KG', grupo: 'Queijos e Lacticínios', categoria: 'Queijo Mozzarella', pc: 8.5, pv: 11.32, iva: 6, umv: 'UN', obs: 'Disponibilidade total', substituto: '977660 · QUEIJO MOZZARELLA STICKS ARLA PRO 2KG', precoProposta: 14.41 },
    { sap: '865304', nome: 'QUEIJO PIZZATOPPING ARLA PRO RALADO 2 KG', grupo: 'Queijos e Lacticínios', categoria: 'Outros Queijos', pc: 7.6, pv: 10.8, iva: 23, umv: 'UN', obs: 'Disponibilidade total', precoProposta: 12.35 },
    { sap: '732851', nome: 'QUEIJO EDAM MASTERCHEF FATIAS KG', grupo: 'Queijos e Lacticínios', categoria: 'Queijo Edam', pc: 4.67, pv: 5.86, iva: 6, umv: 'UN', obs: 'Disponibilidade total', substituto: '822053 · QUEIJO EDAM FATIAS 1KG D.VILLAS', precoProposta: 6.38 },
    { sap: '851557', nome: 'OVOS NOSTRUM CLASSE L CARTAO 15 DZ IND', grupo: 'Queijos e Lacticínios', categoria: 'Ovos Gaiola', pc: 29.64, pv: 36.04, iva: 6, umv: 'UN', obs: 'Disponibilidade total', precoProposta: 37.85 },
    { sap: '467788', nome: 'FARINHA TRIGO MASTERCHEF TIPO 55 5 KG', grupo: 'Mercearia', categoria: 'Farinhas', pc: 2.04, pv: 3.07, iva: 6, umv: 'UN', obs: 'Disponibilidade total', substituto: '467792 · FARINHA TIPO 55 MASTERCHEF 25KG', precoProposta: 3.07 },
    { sap: '574270', nome: 'FERMENTO EM PÓ MASTERCHEF 1 KG', grupo: 'Mercearia', categoria: 'Produtos para Doçaria', pc: 2.78, pv: 4.35, iva: 23, umv: 'UN', obs: 'Disponibilidade total', substituto: '101307 · FERMENTO ROYAL 900GR', precoProposta: 4.35 },
    { sap: '847619', nome: 'ARROZ BASMATI ATLANTIC 5KG', grupo: 'Mercearia', categoria: 'Arroz', pc: 6.9, pv: 8.19, iva: 6, umv: 'UN', obs: 'Disponibilidade total', substituto: '521204 · ARROZ BASMATI MASTERCHEF 1 KG', precoProposta: 8.19 },
    { sap: '881883', nome: 'AZEITONA PRETA LAM EXCELENCIA 3KG/1560', grupo: 'Mercearia', categoria: 'Conservas Vegetais', pc: 4.977, pv: 7.39, iva: 23, umv: 'UN', obs: 'Disponibilidade total', substituto: '881884 · AZEITO.PRET LAMIN.BOLSA EXCELENCIA 1.8KG', precoProposta: 7.39 },
    { sap: '664614', nome: 'AZEITONA PRETA OXIDADA RODELAS MASTERCHEF LATA 1,56 KG', grupo: 'Mercearia', categoria: 'Conservas Vegetais', pc: 5.44, pv: 7.71, iva: 23, umv: 'UN', obs: 'Em eliminação · stock só em Lisboa', substituto: '881884 · AZEITO.PRET LAMIN.BOLSA EXCELENCIA 1.8KG', precoProposta: 9.05 },
    { sap: '953572', nome: 'BROCULO 40-60 CONG 2,5 KG', grupo: 'Congelados', categoria: 'Legumes Congelados', pc: 3.33, pv: 5.05, iva: 6, umv: 'UN', obs: 'Disponibilidade total', substituto: '858516 · BROCOLO 40-60 CONG 10 KG', precoProposta: 5.05 },
    { sap: '904879', nome: 'MIST PIMEN TRIC TIRAS JVIRTO CG 2.5KG', grupo: 'Congelados', categoria: 'Legumes Congelados', pc: 4.58, pv: 6.17, iva: 6, umv: 'UN', obs: 'Disponibilidade total', precoProposta: 6.17 },
    { sap: '757619', nome: 'GEL.CAT.GOURMES BAUNILHA 4,5LT', grupo: 'Congelados', categoria: 'Gelados', pc: 5.65, pv: 7.19, iva: 23, umv: 'UN', obs: 'Disponibilidade total', substituto: '757620 · GEL.CAT.GOURMES NATA 4,5LT', precoProposta: 7.19 },
    { sap: '614891', nome: 'GELO EM CUBOS MCHEF 2KG', grupo: 'Congelados', categoria: 'Gelo', pc: 0.43, pv: 0.98, iva: 23, umv: 'CX', obs: 'Disponibilidade total', precoProposta: 0.98 },
    { sap: '842489', nome: 'SALMAO FUMADO UBAGO PRECORT CG +1100GR', grupo: 'Congelados', categoria: 'Peixe Congelado', pc: 17.95, pv: 21.62, iva: 23, umv: 'CX', obs: 'Disponibilidade total', substituto: '829128 · SALMÃO FUMADO NOR.PRÉ CORT CONG +900', precoProposta: 21.62 },
    { sap: '921359', nome: 'LAVA TUDO MULTIUSOS CONCENTRADO NEUTRO MASTERCHEF 5 LT', grupo: 'Detergentes e Higiene', categoria: 'Outros Produtos Limpeza', pc: 4.15, pv: 6.17, iva: 23, umv: 'UN', obs: '', precoProposta: 6.17 },
    { sap: '715447', nome: 'SACOS PLÁSTICOS PARA VÁCUO PACKFILM 20 X 30 100 UN', grupo: 'Bazar', categoria: 'Conservação de Alimentos', pc: 6.4, pv: 10.87, iva: 23, umv: 'UN', obs: '', precoProposta: 10.29 },
    { sap: '102893', nome: 'PALITOS PARA COCKTAIL FAPILOR 1 UN', grupo: 'Bazar', categoria: 'Descartáveis Madeira', pc: 0.27, pv: 0.5, iva: 23, umv: 'CX', obs: '', precoProposta: 0.5 },
    { sap: '980934', nome: 'FIAMBRE DA PÁ PORMINHO FT 500G', grupo: 'Perecíveis', categoria: 'Fiambres Fatias', pc: 2.27, pv: 2.99, iva: 23, umv: 'UN', obs: '', precoProposta: 2.99 },
    { sap: '708978', nome: 'NATAS UHT PARA BATER RENY PICOT 35 % GORDURA 1 LT', grupo: 'Queijos e Lacticínios', categoria: 'Natas', pc: 3.8, pv: 4.65, iva: 6, umv: 'UN', obs: 'Disponibilidade total', substituto: '889212 · NATA PARMALAT PARA BATER UHT LT', precoProposta: 4.65 },
    { sap: '470048', nome: 'LEITE CONDENSADO MASTERCHEF 397 GR', grupo: 'Mercearia', categoria: 'Sobremesas', pc: 0.96, pv: 1.39, iva: 6, umv: 'CX', obs: 'Disponibilidade total', substituto: '828437 · LEITE CONDENSADO BELAVILA 1KG', precoProposta: 1.39 },
    { sap: '868540', nome: 'NOZ MOSCADA MOIDA CARMENCITA 460G PET', grupo: 'Mercearia', categoria: 'Especiarias', pc: 9.31, pv: 12.99, iva: 23, umv: 'UN', obs: 'Disponibilidade total', precoProposta: 12.99 },
    { sap: '757615', nome: 'TOMATE SECO PONTI 1,55 KG', grupo: 'Mercearia', categoria: 'Étnicos Italiano', pc: 8.96, pv: 11.44, iva: 23, umv: 'UN', obs: 'Disponibilidade total', substituto: '708391 · TOMATE SECO PONTI 280GR', precoProposta: 10.5 },
    { sap: '773069', nome: 'CAJU CRU FRUTORRA 1 KG', grupo: 'Mercearia', categoria: 'Frutos Secos', pc: 10.122, pv: 14.41, iva: 6, umv: 'UN', obs: '', substituto: '817741 · CAJU MCHEF FRITO C/SAL 1KG', precoProposta: 14.29 },
    { sap: '911353', nome: 'MASSA FILO MASTERCHEF 250 G', grupo: 'Perecíveis', categoria: 'Massas Refrigeradas', pc: 1.25, pv: 1.75, iva: 23, umv: 'UN', obs: '', precoProposta: 1.75 },
    { sap: '865322', nome: 'QUEIJO BRANCO ARLA PRO CUBOS KG', grupo: 'Queijos e Lacticínios', categoria: 'Queijos Estrangeiros', pc: 6.56, pv: 10.29, iva: 6, umv: 'UN', obs: 'Disponibilidade total', precoProposta: 10.29 },
    { sap: '835424', nome: 'QUEIJO BRIE MASTERCHEF KG', grupo: 'Queijos e Lacticínios', categoria: 'Queijos Estrangeiros', pc: 6.84, pv: 8.44, iva: 6, umv: 'CXP', obs: 'Disponibilidade total', substituto: '11269 · QJ BRIE MG 60%PRESIDENT INTEIRO KG', precoProposta: 8.44 },
    { sap: '983280', nome: 'FIAMBRE PORMINHO SANDWICH FATIADO 500G', grupo: 'Perecíveis', categoria: 'Fiambres Fatias', pc: 1.59, pv: 2.19, iva: 23, umv: 'UN', obs: 'Disponibilidade total', substituto: '954062 · FIAMBRE FATIADO CASA PORTUGUESA 750G', precoProposta: 2.19 },
    { sap: '491800', nome: 'OVOS CODORNIZ MASTERCHEF 12 UNI', grupo: 'Queijos e Lacticínios', categoria: 'Ovos Codorniz', pc: 0.86, pv: 1.27, iva: 6, umv: 'UN', obs: 'Disponibilidade total', precoProposta: 1.27 },
    { sap: '554685', nome: 'VINAGRE DE SIDRA PENINSULAR PET 50 CL', grupo: 'Mercearia', categoria: 'Vinagres', pc: 0.38, pv: 0.48, iva: 23, umv: 'UN', obs: 'Disponibilidade total', substituto: '559933 · VINAGRE GALLO SIDRA 250ML', precoProposta: 0.46 },
    { sap: '461168', nome: 'BOV LOMBO 5+ S/C BRASIL CONG', grupo: 'Congelados', categoria: 'Carne Congelada', pc: 27.0, pv: 32.99, iva: 6, umv: 'KG', obs: 'Disponibilidade total' },
    { sap: '101528', nome: "MAIONESE HELLMANN'S 5 LT", grupo: 'Mercearia', categoria: 'Molhos', pc: 15.707, pv: 17.4, iva: 23, umv: 'UN', obs: 'Disponibilidade total', substituto: '961263 · MAIONESE HEINZ PRO 5 LT' },
    { sap: '442771', nome: 'ABSINTO MILBAR 70 CL', grupo: 'Garrafeira', categoria: 'Aguardente', pc: 7.23, pv: 10.08, iva: 23, umv: 'UN', obs: '' },
    { sap: '705101', nome: 'AGUARDENTE BAGACEIRA AMARELINHA MILBAR 1 LT', grupo: 'Garrafeira', categoria: 'Aguardente', pc: 6.996, pv: 8.23, iva: 23, umv: 'UN', obs: '' },
    { sap: '730649', nome: 'AGUARDENTE DE MEDRONHO CASTELO SILVES 70 CL', grupo: 'Garrafeira', categoria: 'Aguardente', pc: 18.683, pv: 22.34, iva: 23, umv: 'UN', obs: 'Sortido nas 3 plataformas' },
    { sap: '822708', nome: 'AGUA VIMEIRO LISA 0,75L VIDRO', grupo: 'Bebidas', categoria: 'Águas Lisas', pc: 1.096, pv: 1.29, iva: 13, umv: 'CX', obs: 'Sortido nas 3 plataformas', substituto: '120853 · AGUA CARVALHELHOS LT T/P' },
    { sap: '120853', nome: 'ÁGUA LISA CARVALHELHOS VIDRO 1 LT', grupo: 'Bebidas', categoria: 'Águas Lisas', pc: 0.716, pv: 1.01, iva: 13, umv: 'CX', obs: '', substituto: '822708 · AGUA VIMEIRO LISA 0,75L VIDR' },
    { sap: '120856', nome: 'ÁGUA LISA CARVALHELHOS VIDRO 0,5 LT', grupo: 'Bebidas', categoria: 'Águas Lisas', pc: 0.483, pv: 0.7, iva: 13, umv: 'CX', obs: 'Sortido nas 3 plataformas' },
    { sap: '484903', nome: 'CERVEJA COM ALCOOL CERGAL TP 1 LT', grupo: 'Cervejas', categoria: 'Cervejas Brancas', pc: 0.885, pv: 1.09, iva: 23, umv: 'CX', obs: '', substituto: '16709 · CERVEJA C/ALC SAGRES 1LT' },
    { sap: '880531', nome: 'CERVEJA SEM ALCOOL 0.0% SAGRES TP 33 CL', grupo: 'Cervejas', categoria: 'Cervejas Brancas', pc: 0.643, pv: 0.77, iva: 23, umv: 'CX', obs: 'Sortido nas 3 plataformas', substituto: '478234 · CERVEJA S/ALC SUPER BOCK 33CL' },
    { sap: '46551', nome: 'ABACATE HASS MATURADO RCH', grupo: 'Frutas e Legumes', categoria: 'Frutas e Legumes', pc: 3.86, pv: 4.49, iva: 6, umv: 'CXP', obs: 'Preço semanal (frescos)', precoProposta: 4.49 },
    { sap: '626563', nome: 'TOMATE CHERRY KG RCH', grupo: 'Frutas e Legumes', categoria: 'Frutas e Legumes', pc: 5.41, pv: 6.29, iva: 6, umv: 'CXP', obs: 'Preço semanal (frescos)', precoProposta: 6.29 },
    { sap: '276809', nome: 'LIMAO CAL 3/4 RCH', grupo: 'Frutas e Legumes', categoria: 'Frutas e Legumes', pc: 1.62, pv: 1.85, iva: 6, umv: 'CXP', obs: 'Preço semanal (frescos)', precoProposta: 1.85 },
    { sap: '277726', nome: 'ALFACE ICEBERG RCH', grupo: 'Frutas e Legumes', categoria: 'Frutas e Legumes', pc: 2.66, pv: 2.99, iva: 6, umv: 'CXP', obs: 'Preço semanal (frescos)', precoProposta: 2.99 }
];

export const DESCONTINUADOS = [
    { sap: '955135', nome: 'AZEITONA PRETA OXIDADA MASTERCHEF 18/20 2,75kg', substitutoSap: '664614', substitutoNome: 'AZEITONA PTA OX ROD MCHEF 1,56KG', desde: '01/08/2026' },
    { sap: '715118', nome: 'PÃO HAMBURGUER MASTERCHEF 220 GR', substitutoSap: '7449', substitutoNome: 'PÃO HAMBURGUER BIMBO 4 UN 220 G', desde: '01/08/2026' },
    { sap: '843196', nome: 'AMENDOIM FRITO ITAC SEM PELE 2 KG', substitutoSap: '1011596', substitutoNome: 'AMENDOIM FRITO ITAC S/PELE 2,5 KG', desde: '01/08/2026' },
    { sap: '53376', nome: 'COGUMELOS LAMINADOS MASTERCHEF 780 G', substitutoSap: '1002649', substitutoNome: 'COGUMELOS LAMINADOS MCHEF 780G', desde: '01/08/2026' },
    { sap: '692028', nome: 'IOGURTE SÓLIDO AROMA AMANHECER NATURAL 125 G', substitutoSap: '1009123', substitutoNome: 'IOG NATURAL AMANHECER PACK 8X125G', desde: '01/08/2026' },
    { sap: '872494', nome: 'LOURO MOIDO CARMENCITA 400G PET', substitutoSap: '890333', substitutoNome: 'FOLHA DE LOURO CARMENCITA 40G PET', desde: '01/08/2026' },
    { sap: '416318', nome: 'BARRAS DE CEREAIS NESTLÉ FITNESS 6 X 23,5 GR', substitutoSap: '941289', substitutoNome: 'BARRAS MIX AMANH FRUTOS SECOS 30GR', desde: '01/08/2026' },
    { sap: '416320', nome: 'BARRAS DE CEREAIS NESTLÉ FITNESS MORANGO 6 X 23,5 GR', substitutoSap: '910013', substitutoNome: 'BARRA F.SCOS AMANHECER AMEND/ARANDOS 30G', desde: '01/08/2026' }
];

export const ABAIXO_CUSTO = [
    { sap: '912359', nome: 'CAIXA DE CARTÃO PARA CREPE 100 UN', area: 'Bazar', pc: 7.0, pv: 2.0 },
    { sap: '910020', nome: 'VINHO BRANCO REG. ALENTEJANO HERDADE DO SOBROSO BARRIQUE 2019 75 CL', area: 'Garrafeira', pc: 6.65, pv: 2.99 },
    { sap: '595748', nome: 'DET PARAAUTO LAV TASKI JONTEC 300', area: 'Detergentes', pc: 14.65, pv: 7.82 },
    { sap: '908716', nome: 'DOSEADOR ABS DE SAB LIQ/DESIF', area: 'Bazar', pc: 15.0, pv: 9.0 },
    { sap: '974730', nome: 'BEBIDA DE CEREAIS COM CAFÉ MOKAMBO 200 G', area: 'Mercearia', pc: 4.4, pv: 2.86 },
    { sap: '912366', nome: 'CAIXA DE CARTÃO HOT DOG 100 UN', area: 'Bazar', pc: 6.0, pv: 4.0 },
    { sap: '542068', nome: 'LEITE CONDENSADO COZIDO NESTLÉ 397 GR', area: 'Mercearia', pc: 2.55, pv: 2.17 },
    { sap: '909983', nome: 'VINHO BRANCO REG. ALENTEJANO HERDADE DO SOBROSO SOBRO 2019 75 CL', area: 'Garrafeira', pc: 4.1, pv: 2.99 }
];
