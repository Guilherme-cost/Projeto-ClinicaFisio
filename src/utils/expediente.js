// Cálculos e validações do expediente, só para a interface.
// Quem manda de verdade é a API (a grade de horários vem pronta dela).

// "08:30" -> 510. Qualquer coisa fora de HH:mm -> null.
export function paraMin(hora) {
  const m = /^(\d{2}):(\d{2})/.exec(String(hora ?? ""));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

// Estimativa de quantos horários cabem (pulando o intervalo). Só para exibir.
export function contarHorarios({ inicio, fim, intervaloInicio, intervaloFim, minutos }) {
  const ini = paraMin(inicio);
  const f = paraMin(fim);
  const passo = Number(minutos);
  if (ini === null || f === null || !Number.isInteger(passo) || passo < 1 || f <= ini) return 0;

  const ii = paraMin(intervaloInicio);
  const ifim = paraMin(intervaloFim);
  const temIntervalo = ii !== null && ifim !== null && ifim > ii;

  let t = ini;
  let total = 0;
  while (t + passo <= f) {
    if (temIntervalo && t < ifim && t + passo > ii) {
      t = ifim; // pula o intervalo
      continue;
    }
    total++;
    t += passo;
  }
  return total;
}

// Devolve a mensagem do primeiro problema, ou "" se estiver tudo certo.
export function validarExpediente({ inicio, fim, intervaloInicio, intervaloFim, minutos }) {
  const ini = paraMin(inicio);
  const f = paraMin(fim);
  if (ini === null || f === null) return "Informe o início e o fim do expediente.";
  if (f <= ini) return "O fim deve ser depois do início.";

  const passo = Number(minutos);
  if (!Number.isInteger(passo) || passo < 1 || passo > 480) {
    return "Os minutos por horário devem ser um número inteiro de 1 a 480.";
  }

  const ii = paraMin(intervaloInicio);
  const ifim = paraMin(intervaloFim);
  if ((ii === null) !== (ifim === null)) {
    return "Informe o início e o fim do intervalo (ou deixe os dois em branco).";
  }
  if (ii !== null) {
    if (ifim <= ii) return "O fim do intervalo deve ser depois do início.";
    if (ii < ini || ifim > f) return "O intervalo deve estar dentro do expediente.";
  }
  return "";
}