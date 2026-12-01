import { api, comQuery } from "./api";
import { ROTAS } from "../config/apiRoutes";
import { idGrupoAtual } from "./escopo";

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

// DELETE /api/fila-dia/{idDaFila} -> 204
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
export async function listarProfissionais() {
  const lista = await api(comQuery(ROTAS.profissionais, { idGrupo: grupo() }));
  return (lista ?? [])
    .filter((p) => p.ativo ?? p.inativo === 0)
    .map((p) => ({ id: p.id, nome: p.nome, especialidade: p.especialidade ?? "" }));
}