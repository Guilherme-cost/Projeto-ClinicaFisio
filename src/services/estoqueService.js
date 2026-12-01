import { api, comQuery } from "./api";
import { ROTAS } from "../config/apiRoutes";
import { idGrupoAtual } from "./escopo";

// Toda chamada do Estoque precisa de grupo.
// Master: usa o grupo escolhido no topo (sem grupo, lança erro).
// Demais perfis: idGrupoAtual() devolve null e o parâmetro nem vai na URL.
const grupo = () => idGrupoAtual({ obrigatorio: true });

// GET /api/estoque/resumo -> os 4 cards do topo
export async function obterResumo() {
  const r = await api(comQuery(ROTAS.estoqueResumo, { idGrupo: grupo() }));
  return { itensCadastrados: 0, estoqueBaixo: 0, criticos: 0, movimentacoesNoMes: 0, ...(r ?? {}) };
}

// GET /api/estoque/categorias -> ["Acessórios", "Eletroterapia", ...]
export async function listarCategorias() {
  const r = await api(comQuery(ROTAS.estoqueCategorias, { idGrupo: grupo() }));
  return r ?? [];
}

// GET /api/estoque/itens?busca=&situacao=&categoria=&inativo=
// situacao: "ok" | "baixo" | "critico". inativo: 0 (padrão) ou 1.
export async function listarItens({ busca, situacao, categoria, inativo } = {}) {
  const lista = await api(
    comQuery(ROTAS.estoqueItens, { busca, situacao, categoria, inativo, idGrupo: grupo() })
  );
  return lista ?? [];
}

export async function obterItem(id) {
  return api(comQuery(ROTAS.estoqueItem(id), { idGrupo: grupo() }));
}

// POST -> 201. dados: { nome, codigo, categoria, minimo, quantidadeInicial }. Erro 409 CODIGO_JA_EXISTE.
export async function criarItem(dados) {
  return api(comQuery(ROTAS.estoqueItens, { idGrupo: grupo() }), { method: "POST", corpo: dados });
}

// PUT. dados: { nome, codigo, categoria, minimo }. Não altera a quantidade.
export async function atualizarItem(id, dados) {
  return api(comQuery(ROTAS.estoqueItem(id), { idGrupo: grupo() }), { method: "PUT", corpo: dados });
}

// DELETE -> 204 (inativa, não apaga)
export async function inativarItem(id) {
  return api(comQuery(ROTAS.estoqueItem(id), { idGrupo: grupo() }), { method: "DELETE" });
}

// PATCH -> 204
export async function reativarItem(id) {
  return api(comQuery(ROTAS.reativarItemEstoque(id), { idGrupo: grupo() }), { method: "PATCH" });
}

// dados: { quantidade, motivo? }. Resposta: { movimentacao, item } (item já atualizado)
export async function registrarEntrada(id, dados) {
  return api(comQuery(ROTAS.estoqueEntrada(id), { idGrupo: grupo() }), { method: "POST", corpo: dados });
}

// Mesmo corpo. Erro 409 ESTOQUE_INSUFICIENTE (o "title" já diz o saldo atual).
export async function registrarSaida(id, dados) {
  return api(comQuery(ROTAS.estoqueSaida(id), { idGrupo: grupo() }), { method: "POST", corpo: dados });
}

// GET /api/estoque/movimentacoes?idItem=&tipo=&de=&ate=&limite=  (mais recentes primeiro)
export async function movimentacoes({ idItem, tipo, de, ate, limite } = {}) {
  const lista = await api(
    comQuery(ROTAS.estoqueMovimentacoes, { idItem, tipo, de, ate, limite, idGrupo: grupo() })
  );
  return lista ?? [];
}

// POST. corpo: { itens: [{ idItem, quantidadeContada }], observacao? }
// Resposta: { ajustados, semDiferenca, ajustes }
export async function registrarInventario(corpo) {
  return api(comQuery(ROTAS.estoqueInventario, { idGrupo: grupo() }), { method: "POST", corpo });
}