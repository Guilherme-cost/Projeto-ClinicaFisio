import { useState } from "react";
import { LuCopy, LuX } from "react-icons/lu";
import { contarHorarios, validarExpediente } from "../utils/expediente";

// Linha inicial de cada profissional
function linhaInicial(p, jaTem, marcar) {
  return {
    incluir: marcar && !jaTem,
    inicio: "08:00",
    fim: "12:00",
    minutos: 30,
    intervaloInicio: "",
    intervaloFim: "",
  };
}

function CriarFilaModal({ rotuloData, data, profissionais, idsComFila, podeCopiar, rotuloCopiar, onSalvar, onCopiar, onFechar }) {
  const unico = profissionais.length === 1; // Profissional: só a linha dele, já marcada

  const [linhas, setLinhas] = useState(() => {
    const mapa = {};
    profissionais.forEach((p) => {
      mapa[p.id] = linhaInicial(p, idsComFila.has(p.id), unico);
    });
    return mapa;
  });
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  function alterar(id, campo, valor) {
    setLinhas((l) => ({ ...l, [id]: { ...l[id], [campo]: valor } }));
    setErro("");
  }

  function marcarTodos() {
    setLinhas((l) => {
      const novo = { ...l };
      profissionais.forEach((p) => {
        if (!idsComFila.has(p.id)) novo[p.id] = { ...novo[p.id], incluir: true };
      });
      return novo;
    });
  }

  async function enviar(evento) {
    evento.preventDefault();

    const escolhidos = profissionais.filter((p) => linhas[p.id]?.incluir && !idsComFila.has(p.id));
    if (escolhidos.length === 0) {
      setErro("Marque ao menos um profissional para criar a fila.");
      return;
    }

    for (const p of escolhidos) {
      const problema = validarExpediente(linhas[p.id]);
      if (problema) {
        setErro(`${p.nome}: ${problema}`);
        return;
      }
    }

    const corpo = {
      data,
      profissionais: escolhidos.map((p) => {
        const l = linhas[p.id];
        return {
          idProfissional: p.id,
          inicio: l.inicio,
          fim: l.fim,
          intervaloInicio: l.intervaloInicio || null,
          intervaloFim: l.intervaloFim || null,
          minutosPorHorario: Number(l.minutos),
        };
      }),
    };

    setOcupado(true);
    setErro("");
    try {
      await onSalvar(corpo); // se der certo, a tela fecha este modal
    } catch (e) {
      setErro(e.message || "Não foi possível criar a fila.");
      setOcupado(false);
    }
  }

  async function copiar() {
    setOcupado(true);
    setErro("");
    try {
      await onCopiar();
    } catch (e) {
      setErro(e.message || "Não foi possível copiar a fila.");
      setOcupado(false);
    }
  }

  return (
    <div className="modal-fundo">
      <div className="modal fd-modal-largo" role="dialog" aria-modal="true">
        <div className="modal-topo">
          <div>
            <h3>Criar fila do dia</h3>
            <p>{rotuloData}</p>
          </div>
          <button type="button" className="modal-fechar" onClick={onFechar} aria-label="Fechar">
            <LuX />
          </button>
        </div>

        <div className="linha-degrade" />

        <form onSubmit={enviar} noValidate>
          <div className="cf-corpo">
            {podeCopiar && (
              <div className="cf-copiar">
                <button type="button" className="btn-secundario" onClick={copiar} disabled={ocupado}>
                  <LuCopy /> Copiar de ontem
                </button>
                <span>{rotuloCopiar}</span>
              </div>
            )}

            <div className="cf-cabeca">
              <span>
                Profissional
                {!unico && (
                  <button type="button" className="cf-link" onClick={marcarTodos}>
                    marcar todos
                  </button>
                )}
              </span>
              <span>Início</span>
              <span>Fim</span>
              <span>A cada (min)</span>
              <span>Intervalo de</span>
              <span>até</span>
              <span>Horários</span>
            </div>

            {profissionais.map((p) => {
              const l = linhas[p.id];
              const jaTem = idsComFila.has(p.id);
              const off = !l.incluir || jaTem;
              return (
                <div className={`cf-linha ${off ? "desligada" : ""}`} key={p.id}>
                  <label className="cf-nome">
                    <input
                      type="checkbox"
                      checked={l.incluir && !jaTem}
                      disabled={jaTem || unico}
                      onChange={(e) => alterar(p.id, "incluir", e.target.checked)}
                    />
                    <span>
                      <strong>{p.nome}</strong>
                      {jaTem ? <small>Já tem fila neste dia</small> : p.especialidade && <small>{p.especialidade}</small>}
                    </span>
                  </label>
                  <input type="time" aria-label={`Início de ${p.nome}`} value={l.inicio} disabled={off}
                    onChange={(e) => alterar(p.id, "inicio", e.target.value)} />
                  <input type="time" aria-label={`Fim de ${p.nome}`} value={l.fim} disabled={off}
                    onChange={(e) => alterar(p.id, "fim", e.target.value)} />
                  <input type="number" min="1" max="480" aria-label={`Minutos por horário de ${p.nome}`} value={l.minutos} disabled={off}
                    onChange={(e) => alterar(p.id, "minutos", e.target.value)} />
                  <input type="time" aria-label={`Início do intervalo de ${p.nome}`} value={l.intervaloInicio} disabled={off}
                    onChange={(e) => alterar(p.id, "intervaloInicio", e.target.value)} />
                  <input type="time" aria-label={`Fim do intervalo de ${p.nome}`} value={l.intervaloFim} disabled={off}
                    onChange={(e) => alterar(p.id, "intervaloFim", e.target.value)} />
                  <span className="cf-total" title="Estimativa. A grade final vem do servidor.">
                    {off ? "—" : contarHorarios(l)}
                  </span>
                </div>
              );
            })}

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
              Criar fila
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default CriarFilaModal;