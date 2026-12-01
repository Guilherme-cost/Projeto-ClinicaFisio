import { useEffect, useState } from "react";
import { LuLogOut, LuUserPlus, LuX } from "react-icons/lu";
import { podeModerarChat } from "../config/permissoes";
import { useAuth } from "../contexts/AuthContext";
import { useChat } from "../contexts/ChatContext";
import { Avatar } from "./ChatAvatar";
import ChatBuscaUsuarios from "./ChatBuscaUsuarios";
import ChatConfirmacao from "./ChatConfirmacao";
import { useToast } from "./toastContext";

// Gerenciar o grupo: renomear, ver/remover participantes, adicionar e sair.
// Quem pode renomear e remover: o criador do grupo ou quem tem peso de moderação.
// Qualquer participante pode adicionar gente e sair.
function GrupoModal({ idConversa, onFechar }) {
  const toast = useToast();
  const { usuario } = useAuth();
  const { conversas, renomear, adicionarParticipantes, removerParticipante, sair } = useChat();

  const conversa = conversas.find((c) => c.id === idConversa);

  const [nome, setNome] = useState(conversa?.nome ?? "");
  const [salvandoNome, setSalvandoNome] = useState(false);
  const [novos, setNovos] = useState([]); // usuários escolhidos para adicionar
  const [adicionando, setAdicionando] = useState(false);
  const [removendo, setRemovendo] = useState(null); // participante em confirmação
  const [saindo, setSaindo] = useState(false);

  // Se a conversa sumiu (por exemplo, o usuário foi removido do grupo), fecha o modal
  useEffect(() => {
    if (!conversa) onFechar();
  }, [conversa, onFechar]);

  // Acompanha renomeações vindas de outra pessoa
  useEffect(() => {
    setNome(conversa?.nome ?? "");
  }, [conversa?.nome]);

  useEffect(() => {
    const aoTecla = (e) => {
      if (e.key === "Escape" && !removendo && !saindo) onFechar();
    };
    window.addEventListener("keydown", aoTecla);
    return () => window.removeEventListener("keydown", aoTecla);
  }, [removendo, saindo, onFechar]);

  if (!conversa) return null;

  const podeGerenciar = conversa.criadoPor === usuario.id || podeModerarChat(usuario);

  async function salvarNome(evento) {
    evento.preventDefault();
    const n = nome.trim();
    if (n === conversa.nome) return;
    if (n.length < 2) {
      toast.erro("Informe o nome do grupo (2 a 150 caracteres).");
      return;
    }
    setSalvandoNome(true);
    try {
      await renomear(conversa.id, n);
    } catch (e) {
      toast.erro(e.message);
      setNome(conversa.nome ?? "");
    } finally {
      setSalvandoNome(false);
    }
  }

  function alternar(u) {
    setNovos((lista) => (lista.some((x) => x.id === u.id) ? lista.filter((x) => x.id !== u.id) : [...lista, u]));
  }

  async function adicionar() {
    if (novos.length === 0) return;
    setAdicionando(true);
    try {
      await adicionarParticipantes(
        conversa.id,
        novos.map((u) => u.id)
      );
      setNovos([]);
    } catch (e) {
      toast.erro(e.message);
    } finally {
      setAdicionando(false);
    }
  }

  return (
    <div className="modal-fundo">
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal-topo">
          <div>
            <h3>Grupo</h3>
            <p>{conversa.participantes.length} participantes</p>
          </div>
          <button type="button" className="modal-fechar" onClick={onFechar} aria-label="Fechar">
            <LuX />
          </button>
        </div>

        <div className="linha-degrade" />

        <div className="chat-modal-corpo chat-grupo-corpo">
          {podeGerenciar && (
            <form className="chat-grupo-nome" onSubmit={salvarNome} noValidate>
              <div className="campo">
                <label htmlFor="chat-grupo-nome">Nome do grupo</label>
                <input
                  id="chat-grupo-nome"
                  value={nome}
                  maxLength={150}
                  onChange={(e) => setNome(e.target.value)}
                />
              </div>
              <button
                type="submit"
                className="btn-primario"
                disabled={salvandoNome || nome.trim() === (conversa.nome ?? "")}
              >
                Salvar nome
              </button>
            </form>
          )}

          <h4>Participantes</h4>
          <ul className="chat-participantes">
            {conversa.participantes.map((p) => (
              <li key={p.idUsuario}>
                <Avatar nome={p.nome} chave={p.idUsuario} tamanho={34} />
                <span className="chat-usuario-info">
                  <strong>
                    {p.nome}
                    {p.idUsuario === usuario.id && " (você)"}
                  </strong>
                  <small>
                    {p.perfil}
                    {p.idUsuario === conversa.criadoPor && " · criou o grupo"}
                  </small>
                </span>
                {podeGerenciar && p.idUsuario !== usuario.id && (
                  <button
                    type="button"
                    className="chat-remover"
                    onClick={() => setRemovendo(p)}
                    aria-label={`Remover ${p.nome}`}
                    title="Remover do grupo"
                  >
                    <LuX />
                  </button>
                )}
              </li>
            ))}
          </ul>

          <h4>Adicionar participantes</h4>
          <ChatBuscaUsuarios
            onEscolher={alternar}
            selecionados={novos.map((u) => u.id)}
            ignorar={conversa.participantes.map((p) => p.idUsuario)}
            desabilitado={adicionando}
          />
          {novos.length > 0 && (
            <button type="button" className="btn-primario chat-adicionar" onClick={adicionar} disabled={adicionando}>
              <LuUserPlus /> Adicionar {novos.length} {novos.length === 1 ? "pessoa" : "pessoas"}
            </button>
          )}
        </div>

        <div className="modal-rodape chat-grupo-rodape">
          <button type="button" className="chat-sair" onClick={() => setSaindo(true)}>
            <LuLogOut /> Sair do grupo
          </button>
          <button type="button" className="btn-secundario" onClick={onFechar}>
            Fechar
          </button>
        </div>
      </div>

      {removendo && (
        <ChatConfirmacao
          titulo="Remover participante"
          texto={`Remover ${removendo.nome} do grupo?`}
          rotulo="Remover"
          onConfirmar={() => removerParticipante(conversa.id, removendo.idUsuario)}
          onFechar={() => setRemovendo(null)}
        />
      )}

      {saindo && (
        <ChatConfirmacao
          titulo="Sair do grupo"
          texto="Você deixará de receber as mensagens deste grupo. Outra pessoa do grupo pode te adicionar de novo."
          rotulo="Sair do grupo"
          onConfirmar={() => sair(conversa.id)}
          onFechar={() => setSaindo(false)}
        />
      )}
    </div>
  );
}

export default GrupoModal;