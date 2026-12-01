import { useEffect, useState } from "react";
import { LuX } from "react-icons/lu";
import { useToast } from "./toastContext";
import ChatBuscaUsuarios from "./ChatBuscaUsuarios";

// Nova conversa: direta (clicar no usuário) ou em grupo (nome + vários usuários).
// onDireta(idUsuario) e onGrupo(nome, ids) podem lançar erro: ele vira toast e o modal continua aberto.
function NovaConversaModal({ onDireta, onGrupo, onFechar }) {
  const toast = useToast();
  const [aba, setAba] = useState("direta");
  const [nome, setNome] = useState("");
  const [selecionados, setSelecionados] = useState([]); // usuários completos
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    const aoTecla = (e) => {
      if (e.key === "Escape" && !salvando) onFechar();
    };
    window.addEventListener("keydown", aoTecla);
    return () => window.removeEventListener("keydown", aoTecla);
  }, [salvando, onFechar]);

  async function escolherDireta(usuario) {
    if (salvando) return;
    setSalvando(true);
    try {
      await onDireta(usuario.id);
      onFechar();
    } catch (e) {
      toast.erro(e.message);
      setSalvando(false);
    }
  }

  function alternar(usuario) {
    setSelecionados((lista) =>
      lista.some((u) => u.id === usuario.id) ? lista.filter((u) => u.id !== usuario.id) : [...lista, usuario]
    );
  }

  async function criarGrupo(evento) {
    evento.preventDefault();
    const n = nome.trim();
    if (n.length < 2) {
      toast.erro("Informe o nome do grupo (2 a 150 caracteres).");
      return;
    }
    if (selecionados.length === 0) {
      toast.erro("Escolha ao menos um usuário para o grupo.");
      return;
    }

    setSalvando(true);
    try {
      await onGrupo(
        n,
        selecionados.map((u) => u.id)
      );
      onFechar();
    } catch (e) {
      toast.erro(e.message);
      setSalvando(false);
    }
  }

  return (
    <div className="modal-fundo">
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal-topo">
          <div>
            <h3>Nova conversa</h3>
            <p>{aba === "direta" ? "Escolha com quem você quer conversar" : "Dê um nome e escolha os participantes"}</p>
          </div>
          <button type="button" className="modal-fechar" onClick={onFechar} aria-label="Fechar" disabled={salvando}>
            <LuX />
          </button>
        </div>

        <div className="linha-degrade" />

        <form onSubmit={criarGrupo} noValidate>
          <div className="chat-modal-corpo">
            <div className="chat-abas" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={aba === "direta"}
                className={aba === "direta" ? "ativa" : ""}
                onClick={() => setAba("direta")}
              >
                Conversa direta
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={aba === "grupo"}
                className={aba === "grupo" ? "ativa" : ""}
                onClick={() => setAba("grupo")}
              >
                Grupo
              </button>
            </div>

            {aba === "grupo" && (
              <div className="campo">
                <label htmlFor="chat-nome-grupo">Nome do grupo</label>
                <input
                  id="chat-nome-grupo"
                  value={nome}
                  maxLength={150}
                  placeholder="Ex.: Recepção"
                  onChange={(e) => setNome(e.target.value)}
                />
              </div>
            )}

            {aba === "grupo" && selecionados.length > 0 && (
              <div className="chat-chips">
                {selecionados.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    className="chat-chip"
                    onClick={() => alternar(u)}
                    title="Remover do grupo"
                  >
                    {u.nome} <LuX aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}

            <ChatBuscaUsuarios
              onEscolher={aba === "direta" ? escolherDireta : alternar}
              selecionados={selecionados.map((u) => u.id)}
              desabilitado={salvando}
            />
          </div>

          <div className="modal-rodape">
            <button type="button" className="btn-secundario" onClick={onFechar} disabled={salvando}>
              Cancelar
            </button>
            {aba === "grupo" && (
              <button type="submit" className="btn-primario" disabled={salvando}>
                Criar grupo
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

export default NovaConversaModal;