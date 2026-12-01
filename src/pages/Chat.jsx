import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  LuArrowDown,
  LuCheckCheck,
  LuChevronDown,
  LuPencil,
  LuPlus,
  LuSearch,
  LuSend,
  LuTrash2,
} from "react-icons/lu";
import { Avatar, Selo } from "../components/ChatAvatar";
import ChatConfirmacao from "../components/ChatConfirmacao";
import Folha from "../components/Folha";
import GrupoModal from "../components/GrupoModal";
import NovaConversaModal from "../components/NovaConversaModal";
import { useToast } from "../components/toastContext";
import { podeModerarChat } from "../config/permissoes";
import { useAuth } from "../contexts/AuthContext";
import { useChat } from "../contexts/ChatContext";
import "./Pacientes.css";
import "./Chat.css";

const FILTROS = [
  { id: "todos", rotulo: "Todos" },
  { id: "nao-lidas", rotulo: "Não lidas" },
  { id: "grupos", rotulo: "Grupos" },
];

const LIMITE_TEXTO = 4000;

// ---------- Datas (a API manda data e hora local, sem fuso) ----------
const dataDe = (iso) => new Date(iso);
const mesmoDia = (a, b) => a.toDateString() === b.toDateString();
const hora = (iso) => dataDe(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

function rotuloLista(iso) {
  const d = dataDe(iso);
  return mesmoDia(d, new Date()) ? hora(iso) : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

function rotuloDia(iso) {
  const d = dataDe(iso);
  const hoje = new Date();
  const ontem = new Date();
  ontem.setDate(hoje.getDate() - 1);
  if (mesmoDia(d, hoje)) return "Hoje";
  if (mesmoDia(d, ontem)) return "Ontem";
  return d.toLocaleDateString("pt-BR");
}

// ---------- Conversas ----------
const outroParticipante = (c, meuId) => c.participantes.find((p) => p.idUsuario !== meuId);

// Grupo: o nome. Direta: o nome do outro participante.
const tituloDe = (c, meuId) => (c.tipo === "grupo" ? c.nome : (outroParticipante(c, meuId)?.nome ?? "Conversa"));

const primeiroNome = (nome = "") => nome.replace(/^(Dr\.|Dra\.)\s*/, "").split(" ")[0];

function previa(c, meuId) {
  const m = c.ultimaMensagem;
  if (!m) return "Nova conversa";
  if (m.excluida) return "Mensagem apagada";
  const autor = m.idUsuario === meuId ? "Você: " : c.tipo === "grupo" ? `${primeiroNome(m.autor)}: ` : "";
  return `${autor}${m.texto}`;
}

function Chat() {
  const toast = useToast();
  const { usuario } = useAuth();
  const {
    conversas,
    conversaAberta: selecionada,
    abertaId,
    mensagens,
    carregandoConversas,
    carregandoMensagens,
    carregandoAntigas,
    temMaisAntigas,
    estadoConexao,
    semGrupo,
    abrirConversa,
    fecharConversa,
    carregarMaisAntigas,
    enviar,
    editar,
    excluir,
    iniciarDireta,
    criarGrupo,
    reconectar,
  } = useChat();

  const moderador = podeModerarChat(usuario);

  const [filtro, setFiltro] = useState("todos");
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [buscandoMsg, setBuscandoMsg] = useState(false);
  const [termoMsg, setTermoMsg] = useState("");
  const [novaAberta, setNovaAberta] = useState(false);
  const [grupoAberto, setGrupoAberto] = useState(false);
  const [menuId, setMenuId] = useState(null); // mensagem com o menu "⌄" aberto
  const [editandoId, setEditandoId] = useState(null);
  const [textoEdicao, setTextoEdicao] = useState("");
  const [excluindo, setExcluindo] = useState(null); // mensagem em confirmação de exclusão
  const [novasAbaixo, setNovasAbaixo] = useState(false);

  const listaRef = useRef(null);
  const campoRef = useRef(null);
  const posicaoRef = useRef({ conversa: null, primeiro: null, ultimo: null, altura: 0, topo: 0 });

  // Ao trocar de conversa, limpa o que é da conversa anterior
  useEffect(() => {
    setTexto("");
    setBuscandoMsg(false);
    setTermoMsg("");
    setMenuId(null);
    setEditandoId(null);
    setNovasAbaixo(false);
    setGrupoAberto(false);
  }, [abertaId]);

  // Foco no campo de envio ao abrir a conversa
  useEffect(() => {
    if (abertaId && !carregandoMensagens) campoRef.current?.focus();
  }, [abertaId, carregandoMensagens]);

  // Fecha o menu da mensagem ao clicar em qualquer outro lugar
  useEffect(() => {
    if (menuId === null) return undefined;
    const fechar = () => setMenuId(null);
    document.addEventListener("click", fechar);
    return () => document.removeEventListener("click", fechar);
  }, [menuId]);

  // O campo cresce até 5 linhas
  useLayoutEffect(() => {
    const el = campoRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [texto, abertaId]);

  // Rolagem: abre no fim; mensagem nova rola só se você já está perto do fim (ou se é sua);
  // ao carregar mensagens antigas, mantém a posição da tela.
  useLayoutEffect(() => {
    const el = listaRef.current;
    if (!el) return;

    const ant = posicaoRef.current;
    const primeiro = mensagens[0]?.id ?? null;
    const ultimo = mensagens[mensagens.length - 1]?.id ?? null;

    if (ant.conversa !== abertaId) {
      el.scrollTop = el.scrollHeight;
    } else if (primeiro !== null && ant.primeiro !== null && primeiro < ant.primeiro && ultimo === ant.ultimo) {
      el.scrollTop = el.scrollHeight - ant.altura + ant.topo;
    } else if (ultimo !== ant.ultimo) {
      const perto = el.scrollHeight - el.scrollTop - el.clientHeight <= 120;
      const minha = mensagens[mensagens.length - 1]?.idUsuario === usuario.id;
      if (perto || minha || ant.ultimo === null) {
        el.scrollTop = el.scrollHeight;
        setNovasAbaixo(false);
      } else {
        setNovasAbaixo(true);
      }
    }

    posicaoRef.current = { ...ant, conversa: abertaId, primeiro, ultimo };
  }, [mensagens, abertaId, usuario.id]);

  const filtradas = useMemo(
    () =>
      conversas.filter(
        (c) =>
          filtro === "todos" ||
          (filtro === "nao-lidas" && c.naoLidas > 0) ||
          (filtro === "grupos" && c.tipo === "grupo")
      ),
    [conversas, filtro]
  );

  const mensagensVisiveis = useMemo(() => {
    const termo = termoMsg.trim().toLowerCase();
    if (!termo) return mensagens;
    return mensagens.filter((m) => (m.texto ?? "").toLowerCase().includes(termo));
  }, [mensagens, termoMsg]);

  // ---------- Ações ----------

  function carregarMais() {
    const el = listaRef.current;
    if (!el) return;
    posicaoRef.current.altura = el.scrollHeight;
    posicaoRef.current.topo = el.scrollTop;
    carregarMaisAntigas();
  }

  function aoRolar(evento) {
    const el = evento.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight <= 120) setNovasAbaixo(false);
    if (el.scrollTop <= 30 && temMaisAntigas && !carregandoAntigas && !termoMsg) carregarMais();
  }

  function irParaOFim() {
    const el = listaRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    setNovasAbaixo(false);
  }

  async function enviarMensagem() {
    const t = texto.trim();
    if (!t || enviando) return;
    setEnviando(true);
    try {
      await enviar(t);
      setTexto(""); // só limpa depois de enviar; em erro o texto fica
    } catch (e) {
      toast.erro(e.message);
    } finally {
      setEnviando(false);
      campoRef.current?.focus();
    }
  }

  function aoTeclar(evento) {
    if (evento.key === "Enter" && !evento.shiftKey && !evento.nativeEvent.isComposing) {
      evento.preventDefault();
      enviarMensagem();
    }
  }

  function iniciarEdicao(m) {
    setMenuId(null);
    setEditandoId(m.id);
    setTextoEdicao(m.texto ?? "");
  }

  async function salvarEdicao(m) {
    const t = textoEdicao.trim();
    if (!t) {
      toast.erro("Digite uma mensagem.");
      return;
    }
    if (t === m.texto) {
      setEditandoId(null);
      return;
    }
    try {
      await editar(m.id, t);
      setEditandoId(null);
    } catch (e) {
      toast.erro(e.message);
    }
  }

  // ---------- Telas especiais ----------

  if (semGrupo) {
    return (
      <Folha titulo="Chat" subtitulo="Converse com as pessoas da clínica">
        <p className="chat-vazio">Escolha um grupo no topo da página para usar o chat.</p>
      </Folha>
    );
  }

  const outro = selecionada?.tipo === "direta" ? outroParticipante(selecionada, usuario.id) : null;
  const tituloSelecionada = selecionada ? tituloDe(selecionada, usuario.id) : "";

  const acoes = (
    <div className="chat-acoes">
      <button type="button" className="btn-novo" onClick={() => setNovaAberta(true)}>
        <span className="btn-novo-icone">
          <LuPlus />
        </span>
        Nova conversa
      </button>
    </div>
  );

  return (
    <Folha titulo="Chat" subtitulo="Converse com as pessoas da clínica em tempo real" acoes={acoes}>
      {estadoConexao === "reconectando" && <div className="chat-aviso">Reconectando...</div>}
      {estadoConexao === "desconectado" && (
        <div className="chat-aviso erro">
          Chat desconectado. As mensagens novas não chegam em tempo real.
          <button type="button" onClick={reconectar}>
            Reconectar
          </button>
        </div>
      )}

      <div className={`chat-grade ${abertaId ? "tem-aberta" : ""}`}>
        {/* ---------- Lista de conversas ---------- */}
        <aside className="chat-lista">
          <div className="chat-pilulas" role="group" aria-label="Filtrar conversas">
            {FILTROS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={filtro === f.id ? "ativo" : ""}
                aria-pressed={filtro === f.id}
                onClick={() => setFiltro(f.id)}
              >
                {f.rotulo}
              </button>
            ))}
          </div>

          <div className="chat-lista-rolagem">
            {filtradas.map((c) => {
              const titulo = tituloDe(c, usuario.id);
              const outroC = c.tipo === "direta" ? outroParticipante(c, usuario.id) : null;
              return (
                <button
                  key={c.id}
                  type="button"
                  className={`chat-conversa ${c.id === abertaId ? "ativa" : ""} ${c.naoLidas > 0 ? "nova" : ""}`}
                  onClick={() => c.id !== abertaId && abrirConversa(c.id)}
                >
                  <Avatar nome={titulo} grupo={c.tipo === "grupo"} chave={c.id} />
                  <span className="chat-conversa-meio">
                    <span className="chat-conversa-nome">
                      <strong>{titulo}</strong>
                      {outroC && <Selo perfil={outroC.perfil} />}
                    </span>
                    <span className="chat-conversa-previa">{previa(c, usuario.id)}</span>
                  </span>
                  <span className="chat-conversa-lado">
                    <time>{c.ultimaMensagemEm ? rotuloLista(c.ultimaMensagemEm) : ""}</time>
                    {c.naoLidas > 0 && <b aria-label={`${c.naoLidas} não lidas`}>{c.naoLidas}</b>}
                  </span>
                </button>
              );
            })}

            {carregandoConversas && conversas.length === 0 && <p className="chat-vazio">Carregando conversas...</p>}
            {!carregandoConversas && conversas.length === 0 && (
              <p className="chat-vazio">Nenhuma conversa ainda. Clique em Nova conversa.</p>
            )}
            {conversas.length > 0 && filtradas.length === 0 && (
              <p className="chat-vazio">Nenhuma conversa neste filtro.</p>
            )}
          </div>
        </aside>

        {/* ---------- Conversa aberta ---------- */}
        <section className="chat-painel">
          {!selecionada ? (
            <p className="chat-vazio centro">Escolha uma conversa ou comece uma nova.</p>
          ) : (
            <>
              <header className="chat-cabecalho">
                <button type="button" className="chat-voltar" onClick={fecharConversa}>
                  Voltar
                </button>
                <Avatar nome={tituloSelecionada} grupo={selecionada.tipo === "grupo"} chave={selecionada.id} tamanho={42} />

                {selecionada.tipo === "grupo" ? (
                  <button type="button" className="chat-titulo-grupo" onClick={() => setGrupoAberto(true)}>
                    <strong>{tituloSelecionada}</strong>
                    <small>{selecionada.participantes.length} participantes · gerenciar</small>
                  </button>
                ) : (
                  <>
                    <strong>{tituloSelecionada}</strong>
                    <Selo perfil={outro?.perfil} />
                  </>
                )}

                <div className="chat-cabecalho-busca">
                  {buscandoMsg && (
                    <input
                      value={termoMsg}
                      onChange={(e) => setTermoMsg(e.target.value)}
                      placeholder="Buscar na conversa"
                      aria-label="Buscar na conversa"
                      autoFocus
                    />
                  )}
                  <button
                    type="button"
                    aria-label="Buscar na conversa"
                    title="Buscar nas mensagens carregadas"
                    onClick={() => {
                      setBuscandoMsg((v) => !v);
                      setTermoMsg("");
                    }}
                  >
                    <LuSearch />
                  </button>
                </div>
              </header>

              <div className="chat-mensagens-area">
                <div className="chat-mensagens" ref={listaRef} onScroll={aoRolar}>
                  {temMaisAntigas && !termoMsg && (
                    <button
                      type="button"
                      className="chat-mais-antigas"
                      onClick={carregarMais}
                      disabled={carregandoAntigas}
                    >
                      {carregandoAntigas ? "Carregando..." : "Carregar mensagens anteriores"}
                    </button>
                  )}

                  {carregandoMensagens && mensagens.length === 0 && (
                    <p className="chat-vazio centro">Carregando mensagens...</p>
                  )}

                  {mensagensVisiveis.map((m, i) => {
                    const anterior = mensagensVisiveis[i - 1];
                    const novoDia = !anterior || !mesmoDia(dataDe(anterior.criadaEm), dataDe(m.criadaEm));
                    const minha = m.idUsuario === usuario.id;
                    const temMenu = !m.excluida && editandoId !== m.id && (minha || moderador);

                    return (
                      <div key={m.id} className="chat-bloco">
                        {novoDia && <span className="chat-dia">{rotuloDia(m.criadaEm)}</span>}

                        <article className={`chat-msg ${minha ? "minha" : "dela"} ${m.excluida ? "apagada" : ""}`}>
                          {!minha && selecionada.tipo === "grupo" && <span className="chat-remetente">{m.autor}</span>}

                          {editandoId === m.id ? (
                            <div className="chat-edicao">
                              <textarea
                                value={textoEdicao}
                                maxLength={LIMITE_TEXTO}
                                rows={2}
                                autoFocus
                                aria-label="Editar mensagem"
                                onChange={(e) => setTextoEdicao(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" && !e.shiftKey) {
                                    e.preventDefault();
                                    salvarEdicao(m);
                                  }
                                  if (e.key === "Escape") setEditandoId(null);
                                }}
                              />
                              <div>
                                <button type="button" onClick={() => setEditandoId(null)}>
                                  Cancelar
                                </button>
                                <button type="button" className="salvar" onClick={() => salvarEdicao(m)}>
                                  Salvar
                                </button>
                              </div>
                            </div>
                          ) : m.excluida ? (
                            <p className="chat-apagada-texto">Mensagem apagada</p>
                          ) : (
                            <p>{m.texto}</p>
                          )}

                          <footer>
                            {m.editadaEm && !m.excluida && <span className="chat-editada">(editada)</span>}
                            <time>{hora(m.criadaEm)}</time>
                            {minha && !m.excluida && <LuCheckCheck aria-label="Enviada" />}
                          </footer>

                          {temMenu && (
                            <div className="chat-msg-menu">
                              <button
                                type="button"
                                className="chat-msg-menu-btn"
                                aria-label="Ações da mensagem"
                                aria-haspopup="menu"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMenuId(menuId === m.id ? null : m.id);
                                }}
                              >
                                <LuChevronDown />
                              </button>
                              {menuId === m.id && (
                                <div className="chat-msg-menu-lista" role="menu">
                                  {minha && (
                                    <button type="button" role="menuitem" onClick={() => iniciarEdicao(m)}>
                                      <LuPencil /> Editar
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    role="menuitem"
                                    className="perigo"
                                    onClick={() => {
                                      setMenuId(null);
                                      setExcluindo(m);
                                    }}
                                  >
                                    <LuTrash2 /> Excluir
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </article>
                      </div>
                    );
                  })}

                  {!carregandoMensagens && mensagensVisiveis.length === 0 && (
                    <p className="chat-vazio centro">
                      {termoMsg ? "Nenhuma mensagem encontrada." : "Nenhuma mensagem. Diga olá!"}
                    </p>
                  )}
                </div>

                {novasAbaixo && (
                  <button type="button" className="chat-novas" onClick={irParaOFim}>
                    <LuArrowDown /> Novas mensagens
                  </button>
                )}
              </div>

              <form
                className="chat-composer"
                onSubmit={(e) => {
                  e.preventDefault();
                  enviarMensagem();
                }}
              >
                <div className="chat-campo-caixa">
                  <textarea
                    ref={campoRef}
                    className="chat-campo"
                    rows={1}
                    value={texto}
                    maxLength={LIMITE_TEXTO}
                    onChange={(e) => setTexto(e.target.value)}
                    onKeyDown={aoTeclar}
                    placeholder="Escreva uma mensagem... (Enter envia, Shift+Enter quebra a linha)"
                    aria-label="Mensagem"
                  />
                  {texto.length > 3500 && (
                    <span className="chat-contador">
                      {texto.length}/{LIMITE_TEXTO}
                    </span>
                  )}
                </div>
                <button type="submit" className="chat-enviar" aria-label="Enviar" disabled={!texto.trim() || enviando}>
                  <LuSend />
                </button>
              </form>
            </>
          )}
        </section>
      </div>

      {novaAberta && (
        <NovaConversaModal
          onDireta={iniciarDireta}
          onGrupo={criarGrupo}
          onFechar={() => setNovaAberta(false)}
        />
      )}

      {grupoAberto && selecionada?.tipo === "grupo" && (
        <GrupoModal idConversa={selecionada.id} onFechar={() => setGrupoAberto(false)} />
      )}

      {excluindo && (
        <ChatConfirmacao
          titulo="Excluir mensagem"
          texto={
            excluindo.idUsuario === usuario.id
              ? "A mensagem será apagada para todos da conversa."
              : `A mensagem de ${excluindo.autor} será apagada para todos da conversa.`
          }
          rotulo="Excluir"
          onConfirmar={() => excluir(excluindo.id)}
          onFechar={() => setExcluindo(null)}
        />
      )}
    </Folha>
  );
}

export default Chat;