import { api, comQuery } from "./api";
import { ROTAS } from "../config/apiRoutes";
import { idGrupoAtual } from "./escopo";

// Todas as rotas do chat exigem grupo.
// Master: vem do seletor do topo (se estiver em "Todos os grupos", lança o erro pedindo para escolher).
// Demais perfis: idGrupoAtual() devolve null e a API usa o grupo do token.
const url = (caminho, params = {}) =>
  comQuery(caminho, { ...params, idGrupo: idGrupoAtual({ obrigatorio: true }) });

// ---------- Usuários ----------

// busca numérica = id do usuário; texto = parte do nome; vazia = todos do grupo (até 50)
export const buscarUsuarios = (busca) => api(url(ROTAS.chatUsuarios, { busca }));

export const obterUsuario = (id) => api(url(ROTAS.chatUsuario(id)));

// ---------- Conversas ----------

export const listarConversas = () => api(url(ROTAS.chatConversas));

export const obterConversa = (id) => api(url(ROTAS.chatConversa(id)));

// dados: { tipo: "direta" | "grupo", nome, idsUsuarios }. A API responde 201 (nova) ou 200 (direta que já existia).
export const criarConversa = (dados) => api(url(ROTAS.chatConversas), { method: "POST", corpo: dados });

export const renomearConversa = (id, nome) =>
  api(url(ROTAS.chatConversa(id)), { method: "PUT", corpo: { nome } });

// O próprio usuário sai do grupo (conversa direta não tem saída: 409 CONVERSA_DIRETA)
export const sairDaConversa = (id) => api(url(ROTAS.chatConversa(id)), { method: "DELETE" });

export const adicionarParticipantes = (id, idsUsuarios) =>
  api(url(ROTAS.chatParticipantes(id)), { method: "POST", corpo: { idsUsuarios } });

export const removerParticipante = (id, idUsuario) =>
  api(url(ROTAS.chatParticipante(id, idUsuario)), { method: "DELETE" });

// Sem ateIdMensagem, marca tudo como lido
export const marcarLida = (id, ateIdMensagem = null) =>
  api(url(ROTAS.chatLida(id)), { method: "POST", corpo: { ateIdMensagem } });

// ---------- Mensagens ----------

// Mais recentes primeiro. Para as mais antigas, passe antesDe = id da mais antiga que você já tem.
export const listarMensagens = (id, { antesDe, limite } = {}) =>
  api(url(ROTAS.chatMensagens(id), { antesDe, limite }));

export const enviarMensagem = (id, texto) =>
  api(url(ROTAS.chatMensagens(id)), { method: "POST", corpo: { texto } });

export const editarMensagem = (idMensagem, texto) =>
  api(url(ROTAS.chatMensagem(idMensagem)), { method: "PUT", corpo: { texto } });

export const excluirMensagem = (idMensagem) =>
  api(url(ROTAS.chatMensagem(idMensagem)), { method: "DELETE" });