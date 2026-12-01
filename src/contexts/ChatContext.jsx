import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useAuth } from "./AuthContext";
import { useToast } from "../components/toastContext";
import { podeUsarChat } from "../config/permissoes";
import { conectar, desconectar } from "../services/chatHub";
import * as chatService from "../services/chatService";
import { ehMaster, useEscopo } from "../services/escopo";

// Estado global do chat: conversas, não lidas, conversa aberta e conexão em tempo real.
// Fica ACIMA do Layout para que o selo do menu e a conexão funcionem em qualquer tela.
//
// As ações (enviar, editar, excluir, criar...) devolvem o resultado e LANÇAM o erro da API:
// quem chama (a tela) decide como mostrar. As cargas em segundo plano mostram toast.erro sozinhas.

const ChatContext = createContext(null);

const LIMITE = 50; // mensagens por página

// Junta listas de mensagens sem repetir (pelo id), em ordem cronológica. Em repetidas, vale a última lista.
function mesclar(...listas) {
  const mapa = new Map();
  listas.flat().forEach((m) => mapa.set(m.id, m));
  return [...mapa.values()].sort((a, b) => a.id - b.id);
}

const visivel = () => document.visibilityState === "visible";

export function ChatProvider({ children }) {
  const { usuario, estaAutenticado } = useAuth();
  const toast = useToast();
  const { idGrupo } = useEscopo(); // Master: grupo escolhido (null = "Todos os grupos")

  const [conversas, setConversas] = useState([]);
  const [carregandoConversas, setCarregandoConversas] = useState(false);
  const [estadoConexao, setEstadoConexao] = useState("desconectado");
  const [abertaId, setAbertaId] = useState(null);
  const [mensagens, setMensagens] = useState([]); // da conversa aberta, em ordem cronológica
  const [carregandoMensagens, setCarregandoMensagens] = useState(false);
  const [carregandoAntigas, setCarregandoAntigas] = useState(false);
  const [temMaisAntigas, setTemMaisAntigas] = useState(false);
  const [ultimosEventos, setUltimosEventos] = useState([]); // só para acompanhar o tempo real

  const abertaRef = useRef(null); // espelho síncrono de abertaId (os eventos precisam do valor na hora)
  const lidaTimer = useRef(null);
  const handlersRef = useRef({});

  const meuId = usuario?.id ?? null;
  const habilitado = estaAutenticado && podeUsarChat(usuario);
  // Master precisa de um grupo escolhido: sem ele não chamamos a API
  const semGrupo = habilitado && ehMaster() && !idGrupo;

  // ---------- Apoio ----------

  function limparEstado() {
    abertaRef.current = null;
    clearTimeout(lidaTimer.current);
    setConversas([]);
    setAbertaId(null);
    setMensagens([]);
    setTemMaisAntigas(false);
    setCarregandoMensagens(false);
    setCarregandoAntigas(false);
    setUltimosEventos([]);
  }

  // Marca como lida com um pequeno atraso, para não disparar uma chamada por mensagem
  function agendarLida(idConversa) {
    clearTimeout(lidaTimer.current);
    lidaTimer.current = setTimeout(() => {
      chatService.marcarLida(idConversa).catch(() => {});
    }, 500);
  }

  function zerarNaoLidas(id) {
    setConversas((cs) => cs.map((c) => (c.id === id && c.naoLidas ? { ...c, naoLidas: 0 } : c)));
  }

  function removerLocal(id) {
    setConversas((cs) => cs.filter((c) => c.id !== id));
    if (abertaRef.current === id) {
      abertaRef.current = null;
      setAbertaId(null);
      setMensagens([]);
      setTemMaisAntigas(false);
    }
  }

  // Atualiza nome e participantes, mantendo o que é local (naoLidas e ultimaMensagem)
  function atualizarDados(c) {
    setConversas((cs) => cs.map((x) => (x.id === c.id ? { ...x, nome: c.nome, participantes: c.participantes } : x)));
  }

  function inserirConversa(c) {
    setConversas((cs) => (cs.some((x) => x.id === c.id) ? cs : [c, ...cs]));
  }

  function registrar(nome, p) {
    const resumo = p?.idMensagem ?? p?.id ?? p?.idConversa ?? "";
    const em = new Date().toLocaleTimeString("pt-BR");
    setUltimosEventos((lista) => [{ em, nome, resumo: String(resumo) }, ...lista].slice(0, 10));
  }

  // ---------- Eventos do servidor ----------

  function aplicarMensagemNova(m) {
    const aberta = abertaRef.current === m.idConversa;
    const lendo = aberta && visivel();
    const minha = m.idUsuario === meuId;

    if (aberta) setMensagens((ms) => (ms.some((x) => x.id === m.id) ? ms : mesclar(ms, [m])));
    if (lendo && !minha) agendarLida(m.idConversa);

    // Conversa que ainda não está na lista (por exemplo, o evento chegou antes de conversaNova): busca na API
    if (!conversas.some((c) => c.id === m.idConversa)) {
      chatService
        .obterConversa(m.idConversa)
        .then(inserirConversa)
        .catch(() => {});
      return;
    }

    setConversas((cs) => {
      const i = cs.findIndex((c) => c.id === m.idConversa);
      if (i < 0) return cs;
      const atual = cs[i];
      const repetida = atual.ultimaMensagem?.id === m.id; // a mesma mensagem (resposta do POST + evento)
      const somar = !lendo && !minha && !repetida ? 1 : 0;
      const nova = {
        ...atual,
        ultimaMensagem: m,
        ultimaMensagemEm: m.criadaEm,
        naoLidas: lendo ? 0 : atual.naoLidas + somar,
      };
      return [nova, ...cs.slice(0, i), ...cs.slice(i + 1)]; // sobe para o topo
    });
  }

  function aplicarMensagemEditada(m) {
    setMensagens((ms) => ms.map((x) => (x.id === m.id ? m : x)));
    setConversas((cs) => cs.map((c) => (c.ultimaMensagem?.id === m.id ? { ...c, ultimaMensagem: m } : c)));
  }

  function aplicarMensagemExcluida({ idConversa, idMensagem }) {
    setMensagens((ms) => ms.map((x) => (x.id === idMensagem ? { ...x, excluida: true, texto: null } : x)));

    if (abertaRef.current === idConversa) {
      setConversas((cs) =>
        cs.map((c) =>
          c.id === idConversa && c.ultimaMensagem?.id === idMensagem
            ? { ...c, ultimaMensagem: { ...c.ultimaMensagem, excluida: true, texto: null } }
            : c
        )
      );
    } else {
      // Conversa fechada: busca de novo para ter a última mensagem e o contador de não lidas corretos
      chatService
        .obterConversa(idConversa)
        .then((c) => setConversas((cs) => cs.map((x) => (x.id === c.id ? c : x))))
        .catch(() => {});
    }
  }

  function aoEvento(nome, p) {
    registrar(nome, p);
    switch (nome) {
      case "mensagemNova":
        aplicarMensagemNova(p);
        break;
      case "mensagemEditada":
        aplicarMensagemEditada(p);
        break;
      case "mensagemExcluida":
        aplicarMensagemExcluida(p);
        break;
      case "conversaNova":
        inserirConversa({ ...p, naoLidas: 0 });
        break;
      case "conversaAtualizada":
        atualizarDados(p);
        break;
      case "conversaRemovida":
        removerLocal(p.idConversa);
        break;
      case "conversaLida":
        zerarNaoLidas(p.idConversa);
        break;
      default:
        break;
    }
  }

  // ---------- Carga e reconexão ----------

  // Recarrega a lista e, se houver conversa aberta, as mensagens mais recentes dela.
  async function recarregar() {
    try {
      const lista = await chatService.listarConversas();
      const aberta = abertaRef.current;
      setConversas(lista.map((c) => (c.id === aberta && visivel() ? { ...c, naoLidas: 0 } : c)));

      if (aberta) {
        if (!lista.some((c) => c.id === aberta)) {
          removerLocal(aberta);
          return;
        }
        const recentes = await chatService.listarMensagens(aberta, { limite: LIMITE });
        if (abertaRef.current === aberta) {
          setMensagens((ms) => mesclar(ms, [...recentes].reverse()));
          if (visivel()) agendarLida(aberta);
        }
      }
    } catch (e) {
      toast.erro(e.message);
    }
  }

  async function carregarConversas() {
    setCarregandoConversas(true);
    try {
      await recarregar();
    } finally {
      setCarregandoConversas(false);
    }
  }

  const callbacks = {
    aoEvento: (nome, p) => handlersRef.current.aoEvento(nome, p),
    aoEstado: (estado) => handlersRef.current.aoEstado(estado),
    aoReconectar: () => handlersRef.current.aoReconectar(),
  };

  // Os callbacks da conexão sempre enxergam a versão mais recente das funções acima
  useEffect(() => {
    handlersRef.current = { aoEvento, aoEstado: setEstadoConexao, aoReconectar: recarregar };
  });

  // Conecta ao autenticar e quando o Master troca de grupo; encerra no logout
  useEffect(() => {
    limparEstado();

    if (!habilitado || semGrupo) {
      setEstadoConexao("desconectado");
      return undefined;
    }

    carregarConversas();
    conectar(callbacks);
    return () => {
      desconectar();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [habilitado, semGrupo, meuId, idGrupo]);

  // Ao voltar para a aba com uma conversa aberta, ela conta como lida
  useEffect(() => {
    const aoVoltar = () => {
      const id = abertaRef.current;
      if (document.visibilityState === "visible" && id) {
        zerarNaoLidas(id);
        agendarLida(id);
      }
    };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => document.removeEventListener("visibilitychange", aoVoltar);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
    // Título da aba: "(3) FisioCore" enquanto a aba está escondida e há mensagens não lidas
  const totalParaTitulo = conversas.reduce((soma, c) => soma + (c.naoLidas || 0), 0);
  useEffect(() => {
    const original = document.title.replace(/^\(\d+\+?\)\s*/, "");
    const atualizar = () => {
      document.title =
        document.visibilityState !== "visible" && totalParaTitulo > 0
          ? `(${totalParaTitulo > 99 ? "99+" : totalParaTitulo}) ${original}`
          : original;
    };
    atualizar();
    document.addEventListener("visibilitychange", atualizar);
    return () => {
      document.removeEventListener("visibilitychange", atualizar);
      document.title = original;
    };
  }, [totalParaTitulo]);
  
  // ---------- Ações ----------

  async function reconectar() {
    await conectar(callbacks);
    recarregar();
  }

  async function abrirConversa(id) {
    abertaRef.current = id;
    setAbertaId(id);
    setMensagens([]);
    setTemMaisAntigas(false);
    setCarregandoMensagens(true);
    try {
      const lista = await chatService.listarMensagens(id, { limite: LIMITE });
      if (abertaRef.current !== id) return;
      // Mescla com o que chegou por evento enquanto carregava, para não perder mensagem
      setMensagens((ms) => mesclar(ms, [...lista].reverse()));
      setTemMaisAntigas(lista.length >= LIMITE);
      zerarNaoLidas(id);
      chatService.marcarLida(id).catch(() => {});
    } catch (e) {
      if (abertaRef.current === id) {
        if (e.status === 404) removerLocal(id);
        toast.erro(e.message);
      }
    } finally {
      if (abertaRef.current === id) setCarregandoMensagens(false);
    }
  }

  function fecharConversa() {
    abertaRef.current = null;
    setAbertaId(null);
    setMensagens([]);
    setTemMaisAntigas(false);
  }

  async function carregarMaisAntigas() {
    const id = abertaRef.current;
    const maisAntiga = mensagens[0]?.id;
    if (!id || !maisAntiga || !temMaisAntigas || carregandoAntigas) return;

    setCarregandoAntigas(true);
    try {
      const lista = await chatService.listarMensagens(id, { antesDe: maisAntiga, limite: LIMITE });
      if (abertaRef.current !== id) return;
      setMensagens((ms) => mesclar([...lista].reverse(), ms));
      setTemMaisAntigas(lista.length >= LIMITE);
    } catch (e) {
      toast.erro(e.message);
    } finally {
      setCarregandoAntigas(false);
    }
  }

  // Envia para a conversa aberta. Devolve a mensagem criada; em erro, lança (a tela mantém o texto digitado).
  async function enviar(texto) {
    const id = abertaRef.current;
    if (!id) return null;
    const m = await chatService.enviarMensagem(id, texto);
    aplicarMensagemNova(m); // o evento do servidor chega depois e é ignorado por ser repetido
    return m;
  }

  async function editar(idMensagem, texto) {
    const m = await chatService.editarMensagem(idMensagem, texto);
    aplicarMensagemEditada(m);
    return m;
  }

  async function excluir(idMensagem) {
    await chatService.excluirMensagem(idMensagem);
    aplicarMensagemExcluida({ idConversa: abertaRef.current, idMensagem });
  }

  // Abre a conversa direta com o usuário (cria se não existir)
  async function iniciarDireta(idUsuario) {
    const conversa = await chatService.criarConversa({ tipo: "direta", idsUsuarios: [idUsuario] });
    inserirConversa(conversa);
    await abrirConversa(conversa.id);
    return conversa;
  }

  async function criarGrupo(nome, idsUsuarios) {
    const conversa = await chatService.criarConversa({ tipo: "grupo", nome, idsUsuarios });
    inserirConversa(conversa);
    await abrirConversa(conversa.id);
    return conversa;
  }

  async function renomear(id, nome) {
    const conversa = await chatService.renomearConversa(id, nome);
    atualizarDados(conversa);
    return conversa;
  }

  async function sair(id) {
    await chatService.sairDaConversa(id);
    removerLocal(id);
  }

  async function adicionarParticipantes(id, idsUsuarios) {
    const conversa = await chatService.adicionarParticipantes(id, idsUsuarios);
    atualizarDados(conversa);
    return conversa;
  }

  async function removerParticipante(id, idUsuario) {
    await chatService.removerParticipante(id, idUsuario);
    if (idUsuario === meuId) {
      removerLocal(id);
      return;
    }
    atualizarDados(await chatService.obterConversa(id));
  }

  const valor = {
    // estado
    conversas,
    totalNaoLidas: conversas.reduce((soma, c) => soma + (c.naoLidas || 0), 0),
    carregandoConversas,
    estadoConexao, // "conectando" | "conectado" | "reconectando" | "desconectado"
    semGrupo,
    abertaId,
    conversaAberta: conversas.find((c) => c.id === abertaId) ?? null,
    mensagens,
    carregandoMensagens,
    carregandoAntigas,
    temMaisAntigas,
    ultimosEventos,
    // ações
    abrirConversa,
    fecharConversa,
    carregarMaisAntigas,
    enviar,
    editar,
    excluir,
    iniciarDireta,
    criarGrupo,
    renomear,
    sair,
    adicionarParticipantes,
    removerParticipante,
    recarregar,
    reconectar,
  };

  return <ChatContext.Provider value={valor}>{children}</ChatContext.Provider>;
}

export const useChat = () => useContext(ChatContext);