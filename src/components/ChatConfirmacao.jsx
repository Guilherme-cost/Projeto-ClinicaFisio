import { useState } from "react";
import { LuX } from "react-icons/lu";
import { useToast } from "./toastContext";

// Confirmação no mesmo padrão dos modais do sistema.
// onConfirmar pode ser assíncrono: se lançar erro, mostra o toast e mantém o modal aberto.
function ChatConfirmacao({ titulo, texto, rotulo = "Confirmar", onConfirmar, onFechar }) {
  const toast = useToast();
  const [ocupado, setOcupado] = useState(false);

  async function confirmar() {
    setOcupado(true);
    try {
      await onConfirmar();
      onFechar();
    } catch (e) {
      toast.erro(e.message);
      setOcupado(false);
    }
  }

  return (
    <div className="modal-fundo chat-confirmacao">
      <div className="modal" role="alertdialog" aria-modal="true">
        <div className="modal-topo">
          <div>
            <h3>{titulo}</h3>
          </div>
          <button type="button" className="modal-fechar" onClick={onFechar} aria-label="Fechar" disabled={ocupado}>
            <LuX />
          </button>
        </div>

        <div className="linha-degrade" />

        <div className="chat-modal-corpo">
          <p>{texto}</p>
        </div>

        <div className="modal-rodape">
          <button type="button" className="btn-secundario" onClick={onFechar} disabled={ocupado}>
            Cancelar
          </button>
          <button type="button" className="btn-primario chat-btn-perigo" onClick={confirmar} disabled={ocupado}>
            {rotulo}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ChatConfirmacao;