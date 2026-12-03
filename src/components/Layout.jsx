import { useEffect } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  LuClock,
  LuUsers,
  LuPackage,
  LuBell,
  LuMessageSquare,
  LuLayoutDashboard,
  LuFileText,
  LuSettings,
  LuClipboardList,
  LuLogOut,
} from "react-icons/lu";
import { podeVerTela } from "../config/permissoes";
import { useAuth } from "../contexts/AuthContext";
import { useChat } from "../contexts/ChatContext";
import { recalcularNaoLidos, useNaoLidos } from "../services/avisosService";
import { useEscopo } from "../services/escopo";
import AcessoNegado from "./AcessoNegado";
import PainelAcessibilidade from "./PainelAcessibilidade";
import SeletorEscopo from "./SeletorEscopo";
import "./Layout.css";

const menuPrincipal = [
  { nome: "Fila do dia", icone: <LuClipboardList />, caminho: "/fila-dia" },
  { nome: "Fila de Espera", icone: <LuClock />, caminho: "/fila-de-espera" },
  { nome: "Pacientes", icone: <LuUsers />, caminho: "/pacientes" },
  { nome: "Estoque", icone: <LuPackage />, caminho: "/estoque" },
  { nome: "Avisos", icone: <LuBell />, caminho: "/avisos" },
  { nome: "Chat", icone: <LuMessageSquare />, caminho: "/chat" },
];

const menuAdmin = [
  { nome: "Dashboard", icone: <LuLayoutDashboard />, caminho: "/dashboard" },
  { nome: "Documentos", icone: <LuFileText />, caminho: "/documentos" },
  { nome: "Configurações", icone: <LuSettings />, caminho: "/configuracoes" },
];

const maiusculo = (texto) => (texto ? String(texto).toUpperCase() : "—");

function Layout() {
  const { usuario, sair } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const naoLidos = useNaoLidos();
  const { totalNaoLidas } = useChat(); // mensagens do chat não lidas (selo do menu)
  const escopo = useEscopo(); // grupo escolhido pelo Master (null = todos)

  // Recalcula o contador do menu ao entrar e sempre que o Master troca de grupo
  useEffect(() => {
    if (usuario && podeVerTela(usuario, "/avisos")) recalcularNaoLidos();
  }, [escopo.idGrupo, usuario]);

  if (!usuario) return null; // a PrivateRoute já redireciona para o login

  // Só aparece no menu o que o peso do usuário alcança
  const principalVisivel = menuPrincipal.filter((i) => podeVerTela(usuario, i.caminho));
  const adminVisivel = menuAdmin.filter((i) => podeVerTela(usuario, i.caminho));

  // Sair sempre leva ao login. Vai primeiro para o login e só depois limpa a sessão:
  // assim a rota protegida não chega a redirecionar para a apresentação.
  // (A apresentação aparece só quando alguém abre a URL raiz do site.)
  function aoSair() {
    navigate("/login", { replace: true });
    sair();
  }

  function renderItens(lista) {
    return lista.map((item) => (
      <NavLink
        key={item.caminho}
        to={item.caminho}
        className={({ isActive }) => (isActive ? "menu-item ativo" : "menu-item")}
      >
        <span className="icone">{item.icone}</span>
        <span className="texto">{item.nome}</span>

        {item.caminho === "/avisos" && naoLidos > 0 && (
          <>
            <span className="menu-ponto" role="img" aria-label={`${naoLidos} avisos novos`} />
            <span className="menu-pilula">
              {naoLidos} {naoLidos === 1 ? "novo" : "novos"}
            </span>
          </>
        )}

        {item.caminho === "/chat" && totalNaoLidas > 0 && (
          <>
            <span className="menu-ponto" role="img" aria-label={`${totalNaoLidas} mensagens não lidas`} />
            <span className="menu-pilula">
              {totalNaoLidas > 99 ? "99+" : totalNaoLidas} {totalNaoLidas === 1 ? "nova" : "novas"}
            </span>
          </>
        )}
      </NavLink>
    ));
  }

  return (
    <div className="layout">
      <header className="topbar">
        <div className="topbar-logo">
          <span className="logo-nome">FisioCore</span>
          <span className="logo-sub">GESTÃO</span>
        </div>

        <div className="topbar-usuario">
          <SeletorEscopo />
          <span>
            Empresa: <strong>{maiusculo(usuario.empresa)}</strong>
          </span>
          <span>
            Grupo: <strong>{maiusculo(usuario.grupo)}</strong>
          </span>
          <span>
            Perfil: <strong>{maiusculo(usuario.statusUsuario)}</strong>
          </span>
          <span>
            Usuário: <strong>{maiusculo(usuario.nome)}</strong>
          </span>
          <span className="separador" />
          <div className="topbar-icones">
            <PainelAcessibilidade />
            <button
              type="button"
              className="btn-icone"
              onClick={aoSair}
              aria-label="Sair"
              title="Sair"
            >
              <LuLogOut aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <aside className="sidebar">
        <nav className="sidebar-nav">
          {principalVisivel.length > 0 && (
            <>
              <span className="menu-titulo">Menu principal</span>
              {renderItens(principalVisivel)}
            </>
          )}

          {adminVisivel.length > 0 && (
            <>
              <span className="menu-titulo">Administração</span>
              {renderItens(adminVisivel)}
            </>
          )}
        </nav>
      </aside>

      <div className="conteudo">
        <main className="area-pagina">
          {podeVerTela(usuario, pathname) ? (
            // A key faz a tela remontar (e recarregar os dados) quando o Master troca de grupo
            <Outlet key={escopo.idGrupo ?? "todos"} />
          ) : (
            <AcessoNegado />
          )}
        </main>
      </div>
    </div>
  );
}

export default Layout;