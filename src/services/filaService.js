import { api, comQuery } from "./api";
import { ROTAS } from "../config/apiRoutes";
import { expedienteDoProfissional } from "../config/filaPadrao";
import { idGrupoAtual } from "./escopo";
import { HOJE, deISO, ehFimDeSemana } from "../utils/datas";

// Toda chamada das filas precisa de um grupo.
// Master: usa o grupo escolhido no topo (sem grupo, lança erro).
// Demais perfis: idGrupoAtual() devolve null e o parâmetro nem vai na URL.
const grupo = () => idGrupoAtual({ obrigatorio: true });

const opcional = (v) => {
  const t = String(v ?? "").trim();
  return t === "" ? null : t;
};

// ===========================================================================
// FILA DO DIA
// ===========================================================================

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

// ===========================================================================
// AGENDAMENTOS
// Contrato (POST e PUT /api/agendamentos):
//   { inicio: "AAAA-MM-DDTHH:mm:00", idPaciente, idProfissional, idProcedimento,
//     idStatusAgendamento, observacoes }
// A API calcula o fim pela duração do procedimento e decide conflitos de horário.
// ===========================================================================

// GET /api/agendamentos/opcoes -> { profissionais, procedimentos, status? }
// Usada pelas duas telas (Fila do dia e Fila de espera).
// CONFERIR: o nome do campo com a lista de status (aceito: status, statusAgendamento, statusAgendamentos),
// cada item como { id, nome }.
export async function listarOpcoesAgendamento() {
  const r = await api(comQuery(ROTAS.agendamentosOpcoes, { idGrupo: grupo() }));
  return {
    profissionais: r?.profissionais ?? [],
    procedimentos: r?.procedimentos ?? [],
    status: r?.status ?? r?.statusAgendamento ?? r?.statusAgendamentos ?? [],
  };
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
    observacoes: opcional(observacoes),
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

// Cancelar = trocar o status para "Cancelado" (PATCH /api/agendamentos/{id}/status).
// Não exclui: o histórico fica. O id do status vem de /agendamentos/opcoes.
export async function cancelarAgendamento(atual, idStatusCancelado) {
  if (!idStatusCancelado) {
    throw new Error('O status "Cancelado" não foi encontrado nas opções da API.');
  }
  return api(comQuery(`${ROTAS.agendamento(atual.id)}/status`, { idGrupo: grupo() }), {
    method: "PATCH",
    corpo: { idStatusAgendamento: Number(idStatusCancelado) },
  });
}

// DELETE /api/agendamentos/{id}
export async function excluirAgendamento(id) {
  return api(comQuery(ROTAS.agendamento(id), { idGrupo: grupo() }), { method: "DELETE" });
}

// ===========================================================================
// FILA DE ESPERA
// ===========================================================================

export const PRIORIDADES = { alta: "Alta", media: "Média", baixa: "Baixa" };
export const PESO = { alta: 0, media: 1, baixa: 2 };

// De-para: chave da tela <-> id da tabela prioridade_fila (1 Alta, 2 Média, 3 Baixa)
const PRIORIDADE_ID = { alta: 1, media: 2, baixa: 3 };
const PRIORIDADE_CHAVE = { 1: "alta", 2: "media", 3: "baixa" };

const soData = (d) => (d ? String(d).slice(0, 10) : "");

function exigirPrioridade(chave) {
  if (!PRIORIDADE_ID[chave]) throw new Error("Selecione a prioridade.");
}

// API -> tela. Quem ainda não é paciente não tem pacienteId: nome e telefone vêm no próprio item.
function doApi(f) {
  return {
    id: f.id,
    pacienteId: f.idPaciente ?? null,
    jaEPaciente: !!f.jaEPaciente,
    especialidadeId: f.idEspecialidade,
    especialidade: f.especialidade ?? "",
    prioridade: PRIORIDADE_CHAVE[f.idPrioridade] ?? "baixa",
    entrada: soData(f.entrada),
    observacao: f.observacoes ?? "",
    nome: f.nome ?? "",
    cpf: f.cpf ?? "",
    telefone: f.telefone ?? "",
  };
}

export function diasDeEspera(entradaISO) {
  const hoje = new Date(HOJE.getFullYear(), HOJE.getMonth(), HOJE.getDate());
  return Math.round((hoje - deISO(entradaISO)) / 86400000);
}

// ---------- Especialidades (as seções da tela) ----------
export async function listarEspecialidades() {
  const lista = await api(comQuery(ROTAS.especialidades, { inativo: 0, idGrupo: grupo() }));
  return lista.map((e) => ({ id: e.id, nome: e.nome, ativo: true }));
}

// Nova seção = nova especialidade. O peso mínimo é decidido pela API.
export async function criarSecao(nome) {
  const r = await api(comQuery(ROTAS.especialidades, { idGrupo: grupo() }), {
    method: "POST",
    corpo: { nome: String(nome ?? "").trim() },
  });
  return { id: r.id, nome: r.nome };
}

// ---------- Fila ----------
export async function listarFila() {
  const lista = await api(comQuery(ROTAS.filaEspera, { idGrupo: grupo() }));
  return lista.map(doApi);
}

// Aqui só entra quem já é paciente (como na tela atual)
export async function adicionarNaFila({ pacienteId, especialidadeId, prioridade, observacao = "" }) {
  exigirPrioridade(prioridade);

  const r = await api(comQuery(ROTAS.filaEspera, { idGrupo: grupo() }), {
    method: "POST",
    corpo: {
      idEspecialidade: Number(especialidadeId),
      idPrioridade: PRIORIDADE_ID[prioridade],
      idPaciente: Number(pacienteId),
      observacoes: opcional(observacao),
    },
  });
  return doApi(r);
}

// Recebe o item inteiro (a tela manda {...item, prioridade, observacao})
export async function atualizarFila(d) {
  exigirPrioridade(d.prioridade);

  const corpo = {
    idEspecialidade: d.especialidadeId,
    idPrioridade: PRIORIDADE_ID[d.prioridade],
    observacoes: opcional(d.observacao),
  };

  if (d.pacienteId) {
    corpo.idPaciente = d.pacienteId;
  } else {
    corpo.nome = d.nome;
    corpo.cpf = opcional(d.cpf);
    corpo.telefone = opcional(d.telefone);
  }

  const r = await api(comQuery(ROTAS.filaItem(d.id), { idGrupo: grupo() }), { method: "PUT", corpo });
  return r?.id ? doApi(r) : { ...d };
}

// Apaga o registro. O peso mínimo é decidido pela API.
export async function removerDaFila(id) {
  await api(comQuery(ROTAS.filaItem(id), { idGrupo: grupo() }), { method: "DELETE" });
}

// Numa única transação: cria o paciente (se novo), cria o agendamento e tira da fila.
// "inicio" vai sem o Z no final, ex.: "2026-10-21T10:00:00" (horário da clínica).
export async function agendarDaFila(id, { inicio, idProfissional, idProcedimento, observacoes }) {
  return api(comQuery(ROTAS.filaAgendar(id), { idGrupo: grupo() }), {
    method: "POST",
    corpo: {
      inicio,
      idProfissional: Number(idProfissional),
      idProcedimento: Number(idProcedimento),
      observacoes: opcional(observacoes),
    },
  });
}