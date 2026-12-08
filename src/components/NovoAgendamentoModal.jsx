import { useEffect, useState } from "react";
import { LuX } from "react-icons/lu";

const normalizar = (t) =>
  String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

// Cria um agendamento.
//  - com "horarios": já é de um profissional; o usuário escolhe um dos horários livres
//  - sem "horarios": entra em "Sem médico" e depois é arrastado para um horário
// Props: titulo, subtitulo, pacientes [{ id, nome }], procedimentos [{ id, nome }], horarios ["08:00", ...] | null,
//        onSalvar({ idPaciente, idProcedimento, observacoes, hora? }), onFechar()
function NovoAgendamentoModal({ titulo, subtitulo, pacientes, procedimentos, horarios, onSalvar, onFechar }) {
  const [hora, setHora] = useState(horarios?.[0] ?? "");
  const [filtro, setFiltro] = useState("");
  const [idPaciente, setIdPaciente] = useState("");
  const [idProcedimento, setIdProcedimento] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    const aoTeclar = (e) => e.key === "Escape" && !salvando && onFechar();
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [salvando, onFechar]);

  const termo = normalizar(filtro);
  const listaPacientes = termo ? pacientes.filter((p) => normalizar(p.nome).includes(termo)) : pacientes;
  const semOpcoes = pacientes.length === 0 || procedimentos.length === 0;

  async function enviar(e) {
    e.preventDefault();
    if (!idPaciente || !idProcedimento || (horarios?.length && !hora)) {
      setErro("Preencha todos os campos.");
      return;
    }

    setSalvando(true);
    setErro("");
    try {
      const corpo = { idPaciente: Number(idPaciente), idProcedimento: Number(idProcedimento), observacoes };
      if (horarios?.length) corpo.hora = hora;
      await onSalvar(corpo);
    } catch (err) {
      setErro(err.message || "Não foi possível criar o agendamento.");
      setSalvando(false);
    }
  }

  return (
    <div className="fe-fundo" onMouseDown={(e) => e.target === e.currentTarget && !salvando && onFechar()}>
      <form className="fe-modal" role="dialog" aria-modal="true" aria-labelledby="na-titulo" onSubmit={enviar}>
        <div className="fe-topo">
          <h2 id="na-titulo">{titulo}</h2>
          <button type="button" className="fe-fechar" aria-label="Fechar" onClick={onFechar} disabled={salvando}>
            <LuX />
          </button>
        </div>

        <div className="fe-corpo">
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
            <input
              id="na-busca"
              type="search"
              className="fe-campo fe-campo-busca"
              placeholder="Digite para filtrar"
              value={filtro}
              onChange={(e) => setFiltro(e.target.value)}
              autoFocus
            />
            <select
              id="na-paciente"
              className="fe-campo"
              aria-label="Paciente"
              value={idPaciente}
              onChange={(e) => setIdPaciente(e.target.value)}
            >
              <option value="">{listaPacientes.length ? "Selecione" : "Nenhum paciente encontrado"}</option>
              {listaPacientes.map((p) => (
                <option key={p.id} value={p.id}>{p.nome}</option>
              ))}
            </select>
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