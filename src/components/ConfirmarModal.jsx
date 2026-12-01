import { useState } from "react";
import { LuX } from "react-icons/lu";

function ConfirmarModal({ titulo, mensagem, rotuloConfirmar = "Confirmar", perigo = false, onConfirmar, onFechar }) {
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function confirmar() {
    setOcupado(true);
    setErro("");
    try {
      await onConfirmar(); // se der certo, a tela fecha este modal
    } catch (e) {
      setErro(e.message || "Não foi possível concluir a ação.");
      setOcupado(false);
    }
  }

  return (
    <div className="modal-fundo">
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal-topo">
          <div>
            <h3>{titulo}</h3>
          </div>
          <button type="button" className="modal-fechar" onClick={onFechar} aria-label="Fechar">
            <LuX />
          </button>
        </div>

        <div className="linha-degrade" />

        <div className="est-corpo">
          <p>{mensagem}</p>
          {erro && (
            <div className="est-erro" role="alert">
              {erro}
            </div>
          )}
        </div>

        <div className="modal-rodape">
          <button type="button" className="btn-secundario" onClick={onFechar}>
            Cancelar
          </button>
          <button
            type="button"
            className={`btn-primario ${perigo ? "est-perigo" : ""}`}
            onClick={confirmar}
            disabled={ocupado}
          >
            {rotuloConfirmar}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ConfirmarModal;