import { useEffect, useMemo, useState } from "react";
import { LuX } from "react-icons/lu";

const normalizar = (t) =>
  String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const MAX_RESULTADOS = 50;

// Cria um agendamento.
//  - com "horarios": já é de um profissional; o usuário escolhe um dos horários livres
//  - sem "horarios": entra em "Sem médico" e depois é arrastado para um horário
// Props: titulo, subtitulo, pacientes [{ id, nome }], procedimentos [{ id, nome }], horarios ["08:00", ...] | null,
//        onSalvar({ idPaciente, idProcedimento, observacoes, hora? }), onFechar()
function NovoAgendamentoModal({ titulo, subtitulo, pacientes, procedimentos, horarios, onSalvar, onFechar }) {
  const [hora, setHora] = useState(horarios?.[0] ?? "");
  const [filtro, setFiltro] = useState("");
  const [paciente, setPaciente] = useState(null); // { id, nome } escolhido
  const [idProcedimento, setIdProcedimento] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    const aoTeclar = (e) => e.key === "Escape" && !salvando && onFechar();
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [salvando, onFechar]);

  // Cada palavra digitada precisa ser o INÍCIO de alguma palavra do nome:
  // "ana" acha "Ana Souza" e "Maria Ana", mas não "Mariana".
  const { resultados, total } = useMemo(() => {
    const termos = normalizar(filtro).split(/\s+/).filter(Boolean);
    if (termos.length === 0) return { resultados: [], total: 0 };

    const achados = pacientes
      .filter((p) => {
        const palavras = normalizar(p.nome).split(/\s+/);
        return termos.every((t) => palavras.some((w) => w.startsWith(t)));
      })
      .sort((a, b) => {
        const aIni = normalizar(a.nome).startsWith(termos[0]) ? 0 : 1;
        const bIni = normalizar(b.nome).startsWith(termos[0]) ? 0 : 1;
        return aIni - bIni || a.nome.localeCompare(b.nome, "pt-BR");
      });

    return { resultados: achados.slice(0, MAX_RESULTADOS), total: achados.length };
  }, [filtro, pacientes]);

  const semOpcoes = pacientes.length === 0 || procedimentos.length === 0;

  function escolher(p) {
    setPaciente(p);
    setFiltro("");
    setErro("");
  }

  // Enter no campo de busca só escolhe quando há um único resultado (evita escolher o errado)
  function aoTeclarBusca(e) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (resultados.length === 1) escolher(resultados[0]);
  }

  async function enviar(e) {
    e.preventDefault();
    if (!paciente) return setErro("Escolha o paciente.");
    if (!idProcedimento) return setErro("Escolha o procedimento.");
    if (horarios?.length && !hora) return setErro("Escolha o horário.");

    setSalvando(true);
    setErro("");
    try {
      const corpo = { idPaciente: Number(paciente.id), idProcedimento: Number(idProcedimento), observacoes };
      if (horarios?.length) corpo.hora = hora;
      await onSalvar(corpo);
    } catch (err) {
      setErro(err.message || "Não foi possível criar o agendamento.");
      setSalvando(false);
    }
  }

  return (
    <div className="fe-fundo" onMouseDown={(e) => e.target === e.currentTarget && !salvando && onFechar()}>
      <form
        className="fe-modal"
        style={{ display: "flex", flexDirection: "column", maxHeight: "calc(100vh - 32px)", overflow: "hidden" }}
        role="dialog" aria-modal="true" aria-labelledby="na-titulo" onSubmit={enviar}>
        <div className="fe-topo">
          <h2 id="na-titulo">{titulo}</h2>
          <button type="button" className="fe-fechar" aria-label="Fechar" onClick={onFechar} disabled={salvando}>
            <LuX />
          </button>
        </div>

        <div className="fe-corpo" style={{ overflowY: "auto", minHeight: 0 }}>
          {subtitulo && <p className="fe-sub">{subtitulo}</p>}

          {horarios?.length > 0 && (
            <div className="fe-grupo">
              <label className="fe-rotulo" htmlFor="na-hora">Horário</label>
              <select id="na-hora" className="fe-campo" value={hora} onChange={(e) => setHora(e.target.value)}>
                {horarios.map((h) => (
                  <option key={h} value={h}>{h}</option>
                ))}
              </select>
            </div>
          )}

          <div className="fe-grupo">
            <label className="fe-rotulo" htmlFor="na-busca">Paciente</label>

            {paciente ? (
              <div className="na-escolhido">
                <strong>{paciente.nome}</strong>
                <button type="button" className="na-trocar" onClick={() => setPaciente(null)} disabled={salvando}>
                  Trocar
                </button>
              </div>
            ) : (
              <>
                <input
                  id="na-busca"
                  type="search"
                  className="fe-campo fe-campo-busca"
                  placeholder="Digite o nome do paciente"
                  value={filtro}
                  onChange={(e) => setFiltro(e.target.value)}
                  onKeyDown={aoTeclarBusca}
                  autoComplete="off"
                  autoFocus
                />

                {filtro.trim() === "" && <p className="na-dica">Digite o início do nome para buscar.</p>}

                {filtro.trim() !== "" && resultados.length === 0 && (
                  <p className="na-dica">Nenhum paciente encontrado.</p>
                )}

                {resultados.length > 0 && (
                  <ul
                    className="na-lista"
                    style={{ maxHeight: 220, overflowY: "auto", overscrollBehavior: "contain" }}
                    role="listbox"
                    aria-label="Pacientes encontrados"
                  >
                    {resultados.map((p) => (
                      <li key={p.id} role="option" aria-selected="false">
                        <button type="button" className="na-item" onClick={() => escolher(p)}>
                          {p.nome}
                        </button>
                      </li>
                    ))}
                    {total > resultados.length && (
                      <li className="na-mais">+{total - resultados.length} resultados. Continue digitando.</li>
                    )}
                  </ul>
                )}
              </>
            )}
          </div>

          <div className="fe-grupo">
            <label className="fe-rotulo" htmlFor="na-procedimento">Procedimento</label>
            <select
              id="na-procedimento"
              className="fe-campo"
              value={idProcedimento}
              onChange={(e) => setIdProcedimento(e.target.value)}
            >
              <option value="">Selecione</option>
              {procedimentos.map((p) => (
                <option key={p.id} value={p.id}>{p.nome}</option>
              ))}
            </select>
          </div>

          <div className="fe-grupo">
            <label className="fe-rotulo" htmlFor="na-obs">Observações (opcional)</label>
            <textarea
              id="na-obs"
              className="fe-campo fe-area"
              rows={2}
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
            />
          </div>

          {semOpcoes && (
            <p className="fe-alerta">
              A API não devolveu pacientes ou procedimentos. Confira GET /api/pacientes e GET /api/agendamentos/opcoes.
            </p>
          )}
          {erro && <p className="fd-erro-modal" role="alert">{erro}</p>}
        </div>

        <div className="fe-rodape">
          <button type="button" className="fe-btn" onClick={onFechar} disabled={salvando}>
            Cancelar
          </button>
          <button type="submit" className="fe-btn primario" disabled={salvando}>
            {salvando ? "Salvando..." : "Criar agendamento"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default NovoAgendamentoModal;