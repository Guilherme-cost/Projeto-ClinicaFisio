import { HttpTransportType, HubConnectionBuilder, LogLevel } from "@microsoft/signalr";
import { API_URL } from "../config/env";
import { ROTAS } from "../config/apiRoutes";
import { lerSessao } from "./sessao";

// Conexão de tempo real do chat (SignalR). Sem React aqui: só funções.
// O hub só ENTREGA eventos. Enviar, editar, excluir etc. são sempre pelo REST (chatService.js).

export const EVENTOS = [
  "mensagemNova",
  "mensagemEditada",
  "mensagemExcluida",
  "conversaNova",
  "conversaAtualizada",
  "conversaRemovida",
  "conversaLida",
];

let conexao = null;

// callbacks:
//   aoEvento(nome, payload)  -> evento do servidor
//   aoEstado(estado)         -> "conectando" | "conectado" | "reconectando" | "desconectado"
//   aoReconectar()           -> a conexão caiu e voltou (recarregue os dados: eventos perdidos não são reenviados)
export async function conectar({ aoEvento, aoEstado, aoReconectar } = {}) {
  await desconectar();

  const c = new HubConnectionBuilder()
    .withUrl(`${API_URL}${ROTAS.chatHub}`, {
      // O WebSocket do navegador não envia header: o token vai na query string, lido a cada (re)conexão.
      accessTokenFactory: () => lerSessao()?.token ?? "",
      // Sem a etapa de negociação (evita o problema de CORS com origem "*"): só WebSocket.
      skipNegotiation: true,
      transport: HttpTransportType.WebSockets,
    })
    .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
    .configureLogging(LogLevel.Warning)
    .build();

  // Qualquer callback de uma conexão que já foi substituída ou encerrada é ignorado.
  const atual = () => conexao === c;

  EVENTOS.forEach((nome) => c.on(nome, (payload) => atual() && aoEvento?.(nome, payload)));
  c.onreconnecting(() => atual() && aoEstado?.("reconectando"));
  c.onreconnected(() => {
    if (!atual()) return;
    aoEstado?.("conectado");
    aoReconectar?.();
  });
  c.onclose(() => atual() && aoEstado?.("desconectado"));

  conexao = c;
  aoEstado?.("conectando");

  try {
    await c.start();
    if (!atual()) {
      // foi substituída enquanto conectava (ex.: StrictMode do React em desenvolvimento)
      await c.stop().catch(() => {});
      return false;
    }
    aoEstado?.("conectado");
    return true;
  } catch {
    if (atual()) aoEstado?.("desconectado");
    return false;
  }
}

export async function desconectar() {
  const c = conexao;
  conexao = null;
  if (c) {
    try {
      await c.stop();
    } catch {
      // já estava parada
    }
  }
}