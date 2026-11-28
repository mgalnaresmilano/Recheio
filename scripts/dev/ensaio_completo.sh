#!/usr/bin/env bash
# Ensaio completo da demo sem interface, pela ordem do guião (docs/demo-script-recheio.md):
# alerta → renovação com o preço do Cardex → linhas em vermelho → aprovação → PDF → v2 → nova
# aprovação → aceitação → Cardex 2027 → preço de contrato numa proposta nova → reinício.
# Uso: bash scripts/dev/ensaio_completo.sh [org]   (por omissão, recheio)
set -euo pipefail

ORG="${1:-recheio}"
export RCH_ORG="$ORG"
RAIZ="$(cd "$(dirname "$0")/../.." && pwd)"
AGENTE=(node "$RAIZ/scripts/dev/ensaio_agente.mjs")
ULTIMO=/tmp/rch_ultimo.json
LOG=/tmp/rch_ensaio_$(date +%H%M%S).log
falhas=0

titulo() { printf '\n==== %s\n' "$1" | tee -a "$LOG"; }

consulta() {
    sf data query -o "$ORG" -q "$1" --json 2>/dev/null | python3 -c 'import json,sys; r=json.load(sys.stdin)["result"]["records"]; print(r[0]["Id"] if r else "")'
}

apex_debug() {
    sf apex run -o "$ORG" -f "$1" --json 2>/dev/null | python3 -c '
import json,re,sys
d=json.load(sys.stdin); d=d.get("result") or d.get("data")
if not d["success"]:
    print("ENSAIO FALHA " + (d.get("exceptionMessage") or d.get("compileProblem") or "")); sys.exit()
for l in re.findall(r"\|DEBUG\|(.*)", d.get("logs","")): print(l)'
}

passo() {
    local nome=$1 quote=$2 f=/tmp/rch_passo.apex out
    sed -e "s/__PASSO__/$nome/" -e "s/__QUOTE__/$quote/" "$RAIZ/scripts/apex/ensaio_passo.apex" > "$f"
    out=$(apex_debug "$f")
    echo "$out" | tee -a "$LOG"
    if echo "$out" | grep -q "ENSAIO FALHA"; then falhas=$((falhas + 1)); fi
}

agente() {
    if ! "${AGENTE[@]}" "$@" 2>&1 | tee -a "$LOG"; then falhas=$((falhas + 1)); fi
}

ultimo() { python3 -c "import json; print(json.load(open('$ULTIMO')).get('$1',''))"; }

reiniciar() {
    local out
    out=$(apex_debug "$RAIZ/scripts/apex/reiniciar_demo.apex")
    echo "$out" | tee -a "$LOG"
    if ! echo "$out" | grep -q "PRONTA: true"; then
        echo "!! a demo não ficou no ponto de partida" | tee -a "$LOG"
        falhas=$((falhas + 1))
    fi
}

titulo "0 · Ponto de partida"
reiniciar
rm -f "$ULTIMO"
GRUPO=$(consulta "SELECT Id FROM Account WHERE Name = 'Grupo Sabores do Tejo, Lda.' LIMIT 1")
RENOVACAO=$(consulta "SELECT Id FROM Opportunity WHERE Name = 'Renovação Cardex 2027 · Grupo Sabores do Tejo' ORDER BY CreatedDate LIMIT 1")
echo "Grupo $GRUPO · renovação $RENOVACAO" | tee -a "$LOG"

titulo "1 · Painel: agente do território"
agente territorio - "Resume-me o dia" "Que Cardex expiram nos próximos 60 dias?" "!" "Que clientes devo visitar esta semana?" "!" "Onde estou a perder margem?"

titulo "2 · Conta 360: agente do cliente"
agente cliente "$GRUPO" "Resume-me este cliente" "Como está o Cardex vigente?" "O que lhe posso vender a mais?"

titulo "3 · Oportunidade: preparar a renovação e criar a proposta v1"
agente oportunidade "$RENOVACAO" "Prepara a renovação" "!" "Cria a proposta" "!"
V1=$(ultimo Quote)
echo "Proposta v1 $V1" | tee -a "$LOG"

titulo "4 · Proposta v1: margem, descontinuados, detergentes e submissão"
agente proposta "$V1" "Como vai a margem?" "Que linhas estão abaixo do limiar?" "Substitui os descontinuados" "!" \
    "Adiciona os detergentes Masterchef" "!" "Resumo para a Comercial" "!"

titulo "5 · Comercial aprova a v1, PDF e envio ao cliente"
passo aprovar "$V1"
passo pdf "$V1"
passo apresentar "$V1"

titulo "6 · O cliente pede revisão: v2"
agente oportunidade "$RENOVACAO" "O que pediu o cliente?"
agente proposta "$V1" "Responde ao pedido do cliente" "!proteger"
V2=$(ultimo Quote)
echo "Proposta v2 $V2" | tee -a "$LOG"
if [ "$V2" = "$V1" ] || [ -z "$V2" ]; then echo "!! não foi criada a v2" | tee -a "$LOG"; falhas=$((falhas + 1)); fi
agente proposta "$V2" "Como vai a margem?" "Resumo para a Comercial" "!"

titulo "7 · Comercial aprova a v2, PDF, envio e aceitação"
passo aprovar "$V2"
passo pdf "$V2"
passo apresentar "$V2"
passo aceitar "$V2"
echo "A aguardar o Cardex 2027 (queueable)…" | tee -a "$LOG"
sleep 25

titulo "8 · Cardex 2027 e preço de contrato numa proposta nova"
passo cardex "$V2"
passo preco "$V2"
DOCS=$(sf data query -o "$ORG" -q "SELECT COUNT() FROM ContentDocumentLink WHERE LinkedEntityId IN ('$V1','$V2')" --json 2>/dev/null | python3 -c 'import json,sys; print(json.load(sys.stdin)["result"]["totalSize"])')
echo "PDF ligados às propostas: $DOCS" | tee -a "$LOG"
if [ "$DOCS" -lt 2 ]; then echo "!! faltam PDF" | tee -a "$LOG"; falhas=$((falhas + 1)); fi

titulo "9 · Reinício"
reiniciar

titulo "Resultado: $falhas falha(s) · registo em $LOG"
exit $(( falhas > 0 ))
