import { useState } from "react";
import { LuX } from "react-icons/lu";
import { contarHorarios, validarExpediente } from "../utils/expediente";

const hhmm = (v) => (v ? String(v).slice(0, 5) : "");

function EditarFilaModal({ nome, rotuloData, expediente, onSalvar, onFechar }) {
  const [form, setForm] = useState({
    inicio: hhmm(expediente.inicio),
    fim: hhmm(expediente.fim),
    intervaloInicio: hhmm(expediente.intervaloInicio),
    intervaloFim: hhmm(expediente.intervaloFim),
    minutos: expediente.minutosPorHorario ?? 30,
  });
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  function alterar(campo, valor) {
    setForm((f) => ({ ...f, [campo]: valor }));
    setErro("");
  }

  async function enviar(evento) {
    evento.preventDefault();

    const problema = validarExpediente(form);
    if (problema) {
      setErro(problema);
      return;
    }

    setOcupado(true);
    setErro("");
    try {
      await onSalvar({
        inicio: form.inicio,
        fim: form.fim,
        intervaloInicio: form.intervaloInicio || null,
        intervaloFim: form.intervaloFim || null,
        minutosPorHorario: Number(form.minutos),
      });
    } catch (e) {
      // No 409 AGENDAMENTO_FORA_DO_EXPEDIENTE, a lista de pacientes a remarcar vem dentro do "title"
      setErro(e.message || "Não foi possível alterar o horário.");
      setOcupado(false);
    }
  }

  return (
    <div className="modal-fundo">
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal-topo">
          <div>
            <h3>Editar horário</h3>
            <p>
              {nome} · {rotuloData}
            </p>
          </div>
          <button type="button" className="modal-fechar" onClick={onFechar} aria-label="Fechar">
            <LuX />
          </button>
        </div>

        <div className="linha-degrade" />

        <form onSubmit={enviar} noValidate>
          <div className="cf-corpo">
            <div className="cf-grid">
              <div className="campo">
                <label htmlFor="ef-inicio">Início</label>
                <input id="ef-inicio" type="time" value={form.inicio} onChange={(e) => alterar("inicio", e.target.value)} />
              </div>
              <div className="campo">
                <label htmlFor="ef-fim">Fim</label>
                <input id="ef-fim" type="time" value={form.fim} onChange={(e) => alterar("fim", e.target.value)} />
              </div>
              <div className="campo">
                <label htmlFor="ef-min">A cada (min)</label>
                <input id="ef-min" type="number" min="1" max="480" value={form.minutos}
                  onChange={(e) => alterar("minutos", e.target.value)} />
              </div>
              <div className="campo">
                <label htmlFor="ef-ii">Intervalo de</label>
                <input id="ef-ii" type="time" value={form.intervaloInicio}
                  onChange={(e) => alterar("intervaloInicio", e.target.value)} />
              </div>
              <div className="campo">
                <label htmlFor="ef-if">Intervalo até</label>
                <input id="ef-if" type="time" value={form.intervaloFim}
                  onChange={(e) => alterar("intervaloFim", e.target.value)} />
              </div>
            </div>

            <p className="cf-estimativa">
              Horários estimados: <b>{contarHorarios(form)}</b>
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
            <button type="submit" className="btn-primario" disabled={ocupado}>
              Salvar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default EditarFilaModal;