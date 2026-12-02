import Folha from "./Folha";

function AcessoNegado() {
  return (
    <Folha titulo="Acesso negado" subtitulo="Seu grupo não tem permissão para ver esta tela.">
      <p style={{ margin: 0, color: "var(--cor-texto-suave)" }}>
        Procure um usuário Master para solicitar acesso.
      </p>
    </Folha>
  );
}

export default AcessoNegado;