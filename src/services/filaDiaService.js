import { api, comQuery } from "./api";
import { ROTAS } from "../config/apiRoutes";
import { expedienteDoProfissional } from "../config/filaPadrao";
import { idGrupoAtual } from "./escopo";
import { deISO, ehFimDeSemana } from "../utils/datas";

// Toda chamada da Fila do dia precisa de um grupo.
// Master: usa o grupo escolhido no topo (sem grupo, lança erro).
// Demais perfis: idGrupoAtual() devolve null e o parâmetro nem vai na URL.
const grupo = () => idGrupoAtual({ obrigatorio: true });

const RESUMO_VAZIO = {
  total: 0,
  atrasados: 0,
  emAtendimento: 0,
  concluidos: 0,
  aguardando: 0,
  encaixes: 0,
  faltas: 0,
  livres: 0,
};

// GET /api/fila-dia?data=AAAA-MM-DD
export async function obterFila(data) {
  const r = await api(comQuery(ROTAS.filaDia, { data, idGrupo: grupo() }));
  return {
    data: r?.data ?? data,
    idGrupo: r?.idGrupo ?? null,
    resumo: { ...RESUMO_VAZIO, ...(r?.resumo ?? {}) },
    semMedico: r?.semMedico ?? [],
    profissionais: (r?.profissionais ?? []).map((p) => ({ ...p, horarios: p.horarios ?? [] })),
  };
}

// POST /api/fila-dia  -> 201 com a lista criada
// dados: { data, profissionais: [{ idProfissional, inicio, fim, intervaloInicio, intervaloFim, minutosPorHorario }] }
export async function criarFila(dados) {
  return api(comQuery(ROTAS.filaDia, { idGrupo: grupo() }), { method: "POST", corpo: dados });
}

// PUT /api/fila-dia/{idDaFila}  (idDaFila = expediente.id)
// dados: { inicio, fim, intervaloInicio, intervaloFim, minutosPorHorario }
export async function alterarFila(id, dados) {
  return api(comQuery(ROTAS.filaDiaItem(id), { idGrupo: grupo() }), { method: "PUT", corpo: dados });
}

// DELETE /api/fila-dia/{idDaFila} -> 200 OK
// Se a API devolver 200 sem corpo, o api() precisa tolerar resposta vazia.
export async function excluirFila(id) {
  return api(comQuery(ROTAS.filaDiaItem(id), { idGrupo: grupo() }), { method: "DELETE" });
}

// POST /api/fila-dia/copiar -> { copiados, ignorados, expedientes }
// idsProfissionais é opcional (vazio = todos da origem)
export async function copiarFila(dataOrigem, dataDestino, idsProfissionais) {
  const corpo = { dataOrigem, dataDestino };
  if (idsProfissionais?.length) corpo.idsProfissionais = idsProfissionais;
  return api(comQuery(ROTAS.filaDiaCopiar, { idGrupo: grupo() }), { method: "POST", corpo });
}

// GET /api/profissionais -> só os ativos, no formato que a Fila do dia usa
// (a API já devolve os do grupo; o Master manda ?idGrupo= pelo seletor do topo)
// "expediente" é o horário de trabalho do cadastro, se a API mandar (null se não mandar).
export async function listarProfissionais() {
  const lista = await api(comQuery(ROTAS.profissionais, { idGrupo: grupo() }));
  return (lista ?? [])
    .filter((p) => p.ativo ?? p.inativo === 0)
    .map((p) => ({
      id: p.id,
      nome: p.nome,
      especialidade: p.especialidade ?? "",
      expediente: p.expedientePadrao ?? p.expediente ?? p.horarioTrabalho ?? null,
    }));
}

// Monta a fila do dia de uma vez para a lista de profissionais, usando o expediente de cada um
// (o que faltar vem de config/filaPadrao.js). Devolve quantas filas foram criadas.
export async function montarFilaDoDia(data, profissionais) {
  if (!profissionais?.length) return 0;

  const criados = await criarFila({
    data,
    profissionais: profissionais.map((p) => ({
      idProfissional: p.id,
      ...expedienteDoProfissional(p.expediente),
    })),
  });

  return Array.isArray(criados) ? criados.length : profissionais.length;
}

// ---------------------------------------------------------------------------
// Agendamentos. Segue o mesmo contrato do serviço de Agendamentos (que já funciona):
// POST e PUT /api/agendamentos com
//   { inicio: "AAAA-MM-DDTHH:mm:00", idPaciente, idProfissional, idProcedimento,
//     idStatusAgendamento, observacoes }
// A API calcula o fim pela duração do procedimento e decide conflitos de horário.
// ---------------------------------------------------------------------------

// GET /api/agendamentos/opcoes -> { profissionais, procedimentos } (não traz pacientes)
export async function listarOpcoesAgendamento() {
  const r = await api(comQuery(ROTAS.agendamentosOpcoes, { idGrupo: grupo() }));
  return { procedimentos: r?.procedimentos ?? [] };
}

// GET /api/pacientes -> { id, nome }   <- CONFERIR o formato.
// Se já existe um service de pacientes, troque o corpo desta função por uma chamada a ele.
export async function listarPacientes() {
  const r = await api(comQuery(ROTAS.pacientes, { idGrupo: grupo() }));
  const lista = Array.isArray(r) ? r : r?.itens ?? r?.dados ?? [];
  return lista
    .filter((p) => p.ativo ?? (p.inativo != null ? p.inativo === 0 : true))
    .map((p) => ({ id: p.id, nome: p.nome }));
}

// POST /api/agendamentos
// Sem idProfissional o agendamento nasce "Sem médico" (idProfissional: null)  <- CONFERIR se a API aceita.
export async function criarAgendamento({ data, hora, idPaciente, idProcedimento, idProfissional, observacoes }) {
  if (ehFimDeSemana(deISO(data))) {
    throw new Error("A clínica não atende aos sábados e domingos.");
  }

  const corpo = {
    inicio: `${data}T${hora}:00`,
    idPaciente: Number(idPaciente),
    idProfissional: idProfissional ? Number(idProfissional) : null,
    idProcedimento: Number(idProcedimento),
    idStatusAgendamento: null, // a API aplica o status inicial
    observacoes: String(observacoes ?? "").trim() || null,
  };
  return api(comQuery(ROTAS.agendamentos, { idGrupo: grupo() }), { method: "POST", corpo });
}

// Encaixe / anexar médico = PUT do agendamento que já existe, trocando profissional e horário.
// O PUT exige o corpo inteiro, então busco o agendamento no dia e reaproveito paciente, procedimento,
// OBSERVAÇÕES E O STATUS ORIGINAL (Confirmado, Aguardando...) para a troca não alterar nada disso.
export async function alocarAgendamento(id, { data, idProfissional, hora }) {
  const lista = await api(comQuery(ROTAS.agendamentos, { de: data, ate: data, idGrupo: grupo() }));
  const atual = (lista ?? []).find((a) => String(a.id) === String(id));
  if (!atual) throw new Error("Agendamento não encontrado. Atualize a fila e tente de novo.");

  const corpo = {
    inicio: `${data}T${hora}:00`,
    idPaciente: atual.idPaciente,
    idProfissional: Number(idProfissional),
    idProcedimento: atual.idProcedimento,
    idStatusAgendamento: atual.idStatusAgendamento ?? null,
    observacoes: atual.observacoes ?? null,
  };
  return api(comQuery(ROTAS.agendamento(id), { idGrupo: grupo() }), { method: "PUT", corpo });
}

// DELETE /api/agendamentos/{id}   <- CONFERIR (o serviço de Agendamentos não mostra exclusão)
export async function excluirAgendamento(id) {
  return api(comQuery(ROTAS.agendamento(id), { idGrupo: grupo() }), { method: "DELETE" });
}