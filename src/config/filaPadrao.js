// Horário usado para montar a fila do dia automaticamente quando o cadastro do
// profissional não traz expediente próprio (ou traz só parte dele).
export const EXPEDIENTE_PADRAO = {
  inicio: "08:00",
  fim: "18:00",
  intervaloInicio: "12:00",
  intervaloFim: "13:00",
  minutosPorHorario: 30,
};

// Dias em que a fila NÃO é montada sozinha. 0 = domingo ... 6 = sábado.
// A fila ainda pode ser criada à mão pelo botão "Adicionar fila".
export const DIAS_SEM_FILA_AUTOMATICA = [0];

// "08:00:00" -> "08:00"; qualquer outra coisa -> null
const hhmm = (v) => (typeof v === "string" && /^\d{2}:\d{2}/.test(v) ? v.slice(0, 5) : null);

// Recebe o expediente que veio do cadastro do profissional (pode ser null)
// e completa o que faltar com o padrão.
export function expedienteDoProfissional(bruto) {
  const b = bruto ?? {};
  const minutos = Number(b.minutosPorHorario);
  return {
    inicio: hhmm(b.inicio) ?? EXPEDIENTE_PADRAO.inicio,
    fim: hhmm(b.fim) ?? EXPEDIENTE_PADRAO.fim,
    intervaloInicio: hhmm(b.intervaloInicio) ?? EXPEDIENTE_PADRAO.intervaloInicio,
    intervaloFim: hhmm(b.intervaloFim) ?? EXPEDIENTE_PADRAO.intervaloFim,
    minutosPorHorario: Number.isFinite(minutos) && minutos > 0 ? minutos : EXPEDIENTE_PADRAO.minutosPorHorario,
  };
}

// dataISO = "AAAA-MM-DD". Meio-dia evita virar o dia por causa de fuso.
export function diaPermiteFilaAutomatica(dataISO) {
  const dia = new Date(`${dataISO}T12:00:00`).getDay();
  return !DIAS_SEM_FILA_AUTOMATICA.includes(dia);
}