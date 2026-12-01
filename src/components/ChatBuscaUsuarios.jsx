import { useEffect, useState } from "react";
import { LuCheck, LuSearch } from "react-icons/lu";
import { buscarUsuarios } from "../services/chatService";
import { Avatar, Selo } from "./ChatAvatar";

// Busca de usuários do grupo: número = id do usuário; texto = parte do nome.
// selecionados: ids já marcados (aparecem destacados). ignorar: ids que não devem aparecer.
function ChatBuscaUsuarios({ onEscolher, selecionados = [], ignorar = [], desabilitado = false }) {
  const [busca, setBusca] = useState("");
  const [resultados, setResultados] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");

  // Espera 300 ms depois da última tecla. Com o campo vazio, carrega a lista do grupo na hora.
  useEffect(() => {
    let ativo = true;
    setCarregando(true);
    setErro("");

    const timer = setTimeout(
      async () => {
        try {
          const lista = await buscarUsuarios(busca.trim());
          if (ativo) setResultados(lista);
        } catch (e) {
          if (ativo) {
            setResultados([]);
            setErro(e.message);
          }
        } finally {
          if (ativo) setCarregando(false);
        }
      },
      busca ? 300 : 0
    );

    return () => {
      ativo = false;
      clearTimeout(timer);
    };
  }, [busca]);

  const lista = resultados.filter((u) => !ignorar.includes(u.id));

  return (
    <div className="chat-busca-usuarios">
      <div className="chat-busca-campo">
        <LuSearch aria-hidden="true" />
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por id ou nome"
          aria-label="Buscar usuário por id ou nome"
          autoFocus
        />
      </div>

      <div className="chat-busca-lista">
        {carregando && <p className="chat-vazio">Buscando...</p>}
        {!carregando && erro && <p className="chat-vazio erro">{erro}</p>}
        {!carregando && !erro && lista.length === 0 && <p className="chat-vazio">Nenhum usuário encontrado.</p>}

        {!carregando &&
          !erro &&
          lista.map((u) => {
            const marcado = selecionados.includes(u.id);
            return (
              <button
                key={u.id}
                type="button"
                className={`chat-usuario ${marcado ? "marcado" : ""}`}
                disabled={desabilitado}
                onClick={() => onEscolher(u)}
              >
                <Avatar nome={u.nome} chave={u.id} tamanho={36} />
                <span className="chat-usuario-info">
                  <strong>{u.nome}</strong>
                  <small>id {u.id}</small>
                </span>
                <Selo perfil={u.perfil} />
                {marcado && <LuCheck className="chat-usuario-check" aria-label="Selecionado" />}
              </button>
            );
          })}
      </div>
    </div>
  );
}

export default ChatBuscaUsuarios;