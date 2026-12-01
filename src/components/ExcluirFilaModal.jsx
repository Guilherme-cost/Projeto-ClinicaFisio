import { useState } from "react";
import { LuX } from "react-icons/lu";

function ExcluirFilaModal({ nome, rotuloData, onConfirmar, onFechar }) {
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function confirmar() {
    setOcupado(true);
    setErro("");
    try {
      await onConfirmar();
    } catch (e) {
      // 409 FILA_COM_AGENDAMENTOS: só exclui fila sem agendamento ativo
      setErro(e.message || "Não foi possível excluir a fila.");
      setOcupado(false);
    }
  }

  return (
    <div className="modal-fundo">
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal-topo">
          <div>
            <h3>Excluir fila</h3>
            <p>{rotuloData}</p>
          </div>
          <button type="button" className="modal-fechar" onClick={onFechar} aria-label="Fechar">
            <LuX />
          </button>
        </div>

        <div className="linha-degrade" />

        <div className="cf-corpo">
          <p>
            Excluir a fila de <strong>{nome}</strong> neste dia? A fila só pode ser excluída se não tiver
            agendamentos ativos.
          </p>

          {erro && (
            <div className="fd-erro-modal" role="alert">
              {erro}
            </div>
          )}
        </div>

        <div className="modal-rodape">
          <button type="button" className="btn-secundario" onClick={onFechar}>
            Cancelar
          </button>
          <button type="button" className="btn-primario fd-perigo" onClick={confirmar} disabled={ocupado}>
            Excluir fila
          </button>
        </div>
      </div>
    </div>
  );
}

export default ExcluirFilaModal;