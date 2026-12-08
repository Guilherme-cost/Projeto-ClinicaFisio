import { useEffect, useRef, useState } from "react";
import { LuX } from "react-icons/lu";
import "../pages/FilaDia.encaixe.css";

// opcoes: [{ id, nome, especialidade, livres: ["09:00", "09:30", ...] }]
//   "livres" são os horários ainda utilizáveis (no dia de hoje, só os que não passaram).
// onConfirmar({ idProfissional, semHorarioLivre }) -> Promise; se lançar erro, ele aparece no modal.
function EncaixeModal({ opcoes, rotuloData, onConfirmar, onFechar }) {
  const inicial = opcoes.find((o) => o.livres.length > 0) ?? opcoes[0];

  const [idSel, setIdSel] = useState(inicial ? String(inicial.id) : "");
  const [etapa, setEtapa] = useState("escolher"); // "escolher" | "confirmar"
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const seletor = useRef(null);

  const sel = opcoes.find((o) => String(o.id) === idSel);
  const semHorario = !!sel && sel.livres.length === 0;

  useEffect(() => {
    seletor.current?.focus();
  }, []);

  useEffect(() => {
    const aoTeclar = (e) => {
      if (e.key === "Escape" && !salvando) onFechar();
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [salvando, onFechar]);

  async function marcar() {
    if (!sel) return;
    setSalvando(true);
    setErro("");
    try {
      await onConfirmar({ idProfissional: sel.id, semHorarioLivre: semHorario });
    } catch (e) {
      setErro(e.message || "Não foi possível registrar o encaixe.");
      setEtapa("escolher");
    } finally {
      setSalvando(false);
    }
  }

  // Com horário livre marca direto; sem horário livre pede confirmação antes.
  function aoClicarMarcar() {
    if (semHorario) {
      setEtapa("confirmar");
      return;
    }
    marcar();
  }

  return (
    <div
      className="fe-fundo"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !salvando) onFechar();
      }}
    >
      <div className="fe-modal" role="dialog" aria-modal="true" aria-labelledby="fe-titulo">
        <header className="fe-topo">
          <h2 id="fe-titulo">{etapa === "confirmar" ? "Marcar sem horário livre?" : "Novo encaixe"}</h2>
          <button type="button" className="fe-fechar" aria-label="Fechar" onClick={onFechar} disabled={salvando}>
            <LuX />
          </button>
        </header>

        <div className="fe-corpo">
          {etapa === "escolher" && (
            <>
              <p className="fe-sub">Encaixe em {rotuloData}</p>

              <label className="fe-rotulo" htmlFor="fe-prof">
                Profissional
              </label>
              <select
                id="fe-prof"
                ref={seletor}
                className="fe-campo"
                value={idSel}
                onChange={(e) => {
                  setIdSel(e.target.value);
                  setErro("");
                }}
              >
                {opcoes.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nome}
                    {o.especialidade ? ` · ${o.especialidade}` : ""} —{" "}
                    {o.livres.length === 0 ? "sem horário livre" : `${o.livres.length} horário(s) livre(s)`}
                  </option>
                ))}
              </select>

              {sel && semHorario && (
                <p className="fe-alerta" role="status">
                  Este profissional não tem horário livre em {rotuloData}. Você poderá marcar mesmo assim, depois de
                  confirmar.
                </p>
              )}

              {sel && !semHorario && (
                <p className="fe-info">
                  Horários livres: {sel.livres.slice(0, 4).join(", ")}
                  {sel.livres.length > 4 ? "…" : ""}
                </p>
              )}
            </>
          )}

          {etapa === "confirmar" && sel && (
            <p className="fe-alerta" role="alert">
              Não há horário livre para <b>{sel.nome}</b> em {rotuloData}. O encaixe ficará fora da grade e pode atrasar
              os demais atendimentos. Deseja realmente marcar?
            </p>
          )}

          {erro && (
            <p className="fd-erro-modal" role="alert">
              {erro}
            </p>
          )}
        </div>

        <footer className="fe-rodape">
          {etapa === "escolher" ? (
            <>
              <button type="button" className="fe-btn" onClick={onFechar} disabled={salvando}>
                Cancelar
              </button>
              <button type="button" className="fe-btn primario" onClick={aoClicarMarcar} disabled={salvando || !sel}>
                {salvando ? "Marcando..." : "Marcar encaixe"}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="fe-btn" onClick={() => setEtapa("escolher")} disabled={salvando} autoFocus>
                Voltar
              </button>
              <button type="button" className="fe-btn perigo" onClick={marcar} disabled={salvando}>
                {salvando ? "Marcando..." : "Sim, marcar encaixe"}
              </button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}

export default EncaixeModal;