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
// Na tela da Fila do dia só a montagem automática usa isto (o horário em si é definido nas Configurações).
export async function criarFila(dados) {
  return api(comQuery(ROTAS.filaDia, { idGrupo: grupo() }), { method: "POST", corpo: dados });
}

// PUT /api/fila-dia/{idDaFila}  (idDaFila = expediente.id)
// Não é mais chamado pela Fila do dia: horário só se altera nas Configurações.
export async function alterarFila(id, dados) {
  return api(comQuery(ROTAS.filaDiaItem(id), { idGrupo: grupo() }), { method: "PUT", corpo: dados });
}

// DELETE /api/fila-dia/{idDaFila} -> 200 OK
export async function excluirFila(id) {
  return api(comQuery(ROTAS.filaDiaItem(id), { idGrupo: grupo() }), { method: "DELETE" });
}

// POST /api/fila-dia/copiar -> { copiados, ignorados, expedientes }
export async function copiarFila(dataOrigem, dataDestino, idsProfissionais) {
  const corpo = { dataOrigem, dataDestino };
  if (idsProfissionais?.length) corpo.idsProfissionais = idsProfissionais;
  return api(comQuery(ROTAS.filaDiaCopiar, { idGrupo: grupo() }), { method: "POST", corpo });
}

// GET /api/profissionais -> só os ativos, no formato que a Fila do dia usa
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

// Monta a fila do dia de uma vez para a lista de profissionais, usando o expediente de cada um.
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
// Agendamentos. Contrato (POST e PUT /api/agendamentos):
//   { inicio: "AAAA-MM-DDTHH:mm:00", idPaciente, idProfissional, idProcedimento,
//     idStatusAgendamento, observacoes }
// A API calcula o fim pela duração do procedimento e decide conflitos de horário.
// ---------------------------------------------------------------------------

// Acha a lista de status na resposta, seja qual for o nome do campo (status, statusAgendamento,
// listaStatus...) e devolve sempre no formato { id, nome }.
function extrairStatus(r) {
  const lista = Object.entries(r ?? {}).find(([chave, v]) => /status/i.test(chave) && Array.isArray(v))?.[1] ?? [];
  return lista
    .map((s) => ({
      id: s?.id ?? s?.idStatusAgendamento ?? s?.idStatus ?? s?.value,
      nome: s?.nome ?? s?.descricao ?? s?.status ?? s?.titulo ?? s?.label,
    }))
    .filter((s) => s.id != null && s.nome);
}

// GET /api/agendamentos/opcoes -> { procedimentos, status }
export async function listarOpcoesAgendamento() {
  const r = await api(comQuery(ROTAS.agendamentosOpcoes, { idGrupo: grupo() }));
  const status = extrairStatus(r);
  if (status.length === 0) console.warn("[filaDiaService] opções sem lista de status. Resposta:", r);
  return { procedimentos: r?.procedimentos ?? [], status };
}

// GET /api/pacientes -> { id, nome }
export async function listarPacientes() {
  const r = await api(comQuery(ROTAS.pacientes, { idGrupo: grupo() }));
  const lista = Array.isArray(r) ? r : r?.itens ?? r?.dados ?? [];
  return lista
    .filter((p) => p.ativo ?? (p.inativo != null ? p.inativo === 0 : true))
    .map((p) => ({ id: p.id, nome: p.nome }));
}

// POST /api/agendamentos (sem idProfissional o agendamento nasce "Sem médico")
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

// Busca o agendamento completo (idPaciente, idProcedimento, status, observações...) pela lista do dia.
// A fila só traz o resumo de cada cartão; o PUT exige o corpo inteiro.
export async function obterAgendamento(id, data) {
  const lista = await api(comQuery(ROTAS.agendamentos, { de: data, ate: data, idGrupo: grupo() }));
  const atual = (lista ?? []).find((a) => String(a.id) === String(id));
  if (!atual) throw new Error("Agendamento não encontrado. Atualize a fila e tente de novo.");
  return atual;
}

// PUT /api/agendamentos/{id} com o corpo inteiro (data, horário, profissional, procedimento, status, observações)
export async function atualizarAgendamento(id, corpo) {
  return api(comQuery(ROTAS.agendamento(id), { idGrupo: grupo() }), { method: "PUT", corpo });
}

// Arrastar para um horário livre = PUT trocando só profissional e horário; o resto do agendamento é mantido.
export async function alocarAgendamento(id, { data, idProfissional, hora }) {
  const atual = await obterAgendamento(id, data);

  return atualizarAgendamento(id, {
    inicio: `${data}T${hora}:00`,
    idPaciente: atual.idPaciente,
    idProfissional: Number(idProfissional),
    idProcedimento: atual.idProcedimento,
    idStatusAgendamento: atual.idStatusAgendamento ?? null,
    observacoes: atual.observacoes ?? null,
  });
}

// Cancelar: se a API tem o status "Cancelado", troca o status (o histórico fica);
// se não tem, exclui o agendamento. CONFERIR qual das duas a regra de negócio quer.
export async function cancelarAgendamento(atual, idStatusCancelado) {
  if (!idStatusCancelado) return excluirAgendamento(atual.id);

  return atualizarAgendamento(atual.id, {
    inicio: atual.inicio,
    idPaciente: atual.idPaciente,
    idProfissional: atual.idProfissional ?? null,
    idProcedimento: atual.idProcedimento,
    idStatusAgendamento: Number(idStatusCancelado),
    observacoes: atual.observacoes ?? null,
  });
}

// DELETE /api/agendamentos/{id}
export async function excluirAgendamento(id) {
  return api(comQuery(ROTAS.agendamento(id), { idGrupo: grupo() }), { method: "DELETE" });
}