import { PESO_MASTER, PESO_PROFISSIONAL, PESOS_FILA, PESOS_ESTOQUE, PESOS_TELAS, PESOS_CHAT } from "./env";

export { PESO_MASTER };

// Pesos mínimos das funcionalidades (ações). Use sempre o peso, nunca o nome do nível.
export const PESO_MINIMO = {
  retirarDaFila: 1,
  gerenciarUsuarios: 2,
  criarEspecialidade: 2,
  gerenciarAvisos: 2,
  // Fila do dia e horários de trabalho (vêm do .env)
  verTodasFilas: PESOS_FILA.verTodasFilas,
  criarFilaTodos: PESOS_FILA.criarFilaTodos,
  encaixe: PESOS_FILA.encaixe,
  gerenciarHorarios: PESOS_FILA.gerenciarHorarios,
  autorizarExcecao: PESOS_FILA.autorizarExcecao,
  // Estoque (vêm do .env)
  estoqueMovimentar: PESOS_ESTOQUE.movimentar,
  estoqueGerenciar: PESOS_ESTOQUE.gerenciar,
  // Chat (vem do .env)
  chatModerar: PESOS_CHAT.moderar,
};

export const temPeso = (usuario, pesoMinimo) =>
  !!usuario && typeof usuario.peso === "number" && usuario.peso >= pesoMinimo;

// O Profissional (peso 0) só enxerga a própria fila
export const ehProfissional = (usuario) =>
  !!usuario && typeof usuario.peso === "number" && usuario.peso === PESO_PROFISSIONAL;

export const veTodasAsFilas = (usuario) => temPeso(usuario, PESO_MINIMO.verTodasFilas);

// Cria, altera, exclui e copia a fila: quem tem peso para mexer na fila de qualquer
// profissional, ou o Profissional na própria fila (idProfissional do usuário = o da coluna).
export const podeCriarFila = (usuario, idProfissional) =>
  temPeso(usuario, PESO_MINIMO.criarFilaTodos) ||
  (ehProfissional(usuario) &&
    idProfissional != null &&
    usuario.idProfissional != null &&
    usuario.idProfissional === idProfissional);

// Estoque: entrada e saída
export const podeMovimentarEstoque = (usuario) => temPeso(usuario, PESO_MINIMO.estoqueMovimentar);

// Estoque: cadastrar, editar, inativar, reativar e inventário
export const podeGerenciarEstoque = (usuario) => temPeso(usuario, PESO_MINIMO.estoqueGerenciar);

// Chat: todos usam (peso da tela). Moderar = excluir mensagem de outros e gerenciar grupos.
export const podeUsarChat = (usuario) => podeVerTela(usuario, "/chat");
export const podeModerarChat = (usuario) => temPeso(usuario, PESO_MINIMO.chatModerar);

// Telas do sistema. O peso mínimo de cada uma vem do .env (config/env.js).
// A ordem define qual é a primeira tela aberta depois do login.
export const TELAS = [
  { caminho: "/fila-dia", nome: "Fila do dia", peso: PESOS_TELAS.filaDia },
  { caminho: "/agendamentos", nome: "Agendamentos", peso: PESOS_TELAS.agendamentos },
  { caminho: "/fila-de-espera", nome: "Fila de Espera", peso: PESOS_TELAS.filaEspera },
  { caminho: "/pacientes", nome: "Pacientes", peso: PESOS_TELAS.pacientes },
  { caminho: "/estoque", nome: "Estoque", peso: PESOS_TELAS.estoque },
  { caminho: "/avisos", nome: "Avisos", peso: PESOS_TELAS.avisos },
  { caminho: "/chat", nome: "Chat", peso: PESOS_TELAS.chat },
  { caminho: "/dashboard", nome: "Dashboard", peso: PESOS_TELAS.dashboard },
  { caminho: "/documentos", nome: "Documentos", peso: PESOS_TELAS.documentos },
  { caminho: "/configuracoes", nome: "Configurações", peso: PESOS_TELAS.configuracoes },
];

// Aceita o usuário como a API devolve (tem "peso" e "inativo")
export function podeVerTela(usuario, caminho) {
  const tela = TELAS.find((t) => t.caminho === caminho);
  if (!tela || !usuario || usuario.inativo) return false;
  return temPeso(usuario, tela.peso);
}

export function primeiraTelaDoUsuario(usuario) {
  return TELAS.find((t) => podeVerTela(usuario, t.caminho))?.caminho ?? null;
}