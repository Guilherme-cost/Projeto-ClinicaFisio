import { useEffect, useState } from "react";
import { LuX } from "react-icons/lu";
import { obterAgendamento } from "../services/filaDiaService";
import { deISO, ehFimDeSemana } from "../utils/datas";

const normalizar = (t) =>
  String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const nomeDe = (o) => o?.nome ?? o?.descricao ?? o?.titulo ?? "";
const ehCancelado = (s) => normalizar(nomeDe(s)).startsWith("cancel");

// "2026-12-09T08:05:00" -> "08:05"
const horaDe = (v) => {
  const m = String(v ?? "").match(/T(\d{2}:\d{2})/) ?? String(v ?? "").match(/^(\d{2}:\d{2})/);
  return m ? m[1] : "";
};

// Abre ao clicar num agendamento da fila. Permite trocar status, data, horário, médico,
// procedimento e observações, ou cancelar o agendamento. O horário da FILA em si não muda aqui.
//
// somenteStatus: dia que já passou (só status e observações)
// travarProfissional: perfil Profissional (não troca de médico)
function EditarAgendamentoModal({
  resumo,
  data,
  hora,
  idProfissional,
  procedimentos,
  status,
  profissionais,
  somenteStatus,
  travarProfissional,
  onSalvar,
  onCancelarAg,
  onFechar,
}) {
  const [atual, setAtual] = useState(null);
  const [form, setForm] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let vivo = true;
    obterAgendamento(resumo.id, data)
      .then((a) => {
        if (!vivo) return;
        const inicio = String(a.inicio ?? "");
        setAtual(a);
        setForm({
          data: inicio.slice(0, 10) || data,
          hora: horaDe(inicio) || hora || "",
          idProfissional: String(a.idProfissional ?? idProfissional ?? ""),
          idProcedimento: String(a.idProcedimento ?? ""),
          idStatus: String(a.idStatusAgendamento ?? ""),
          observacoes: a.observacoes ?? "",
        });
      })
      .catch((e) => vivo && setErro(e.message || "Não foi possível carregar o agendamento."))
      .finally(() => vivo && setCarregando(false));
    return () => {
      vivo = false;
    };
  }, [resumo.id, data, hora, idProfissional]);

  useEffect(() => {
    const aoTeclar = (e) => e.key === "Escape" && !salvando && onFechar();
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [salvando, onFechar]);

  const set = (campo) => (e) => setForm((f) => ({ ...f, [campo]: e.target.value }));

  // O cancelamento tem botão próprio: não aparece como opção de status
  const statusEditaveis = status.filter((s) => !ehCancelado(s) || String(s.id) === form?.idStatus);
  // Se o status atual não veio na lista, ele entra mesmo assim para o campo não mostrar outro
  if (statusEditaveis.length && form?.idStatus && !statusEditaveis.some((s) => String(s.id) === form.idStatus)) {
    statusEditaveis.unshift({ id: form.idStatus, nome: atual?.status ?? "Status atual" });
  }

  async function salvar() {
    setErro("");
    if (!somenteStatus) {
      if (!form.data || !form.hora) return setErro("Informe a data e o horário.");
      if (ehFimDeSemana(deISO(form.data))) return setErro("A clínica não atende aos sábados e domingos.");
    }
    if (!form.idProcedimento) return setErro("Escolha o procedimento.");

    setSalvando(true);
    try {
      await onSalvar(resumo.id, {
        inicio: `${form.data}T${form.hora.slice(0, 5)}:00`,
        idPaciente: atual.idPaciente,
        idProfissional: form.idProfissional ? Number(form.idProfissional) : null,
        idProcedimento: Number(form.idProcedimento),
        idStatusAgendamento: form.idStatus ? Number(form.idStatus) : null,
        observacoes: form.observacoes.trim() || null,
      });
    } catch (e) {
      setErro(e.message || "Não foi possível salvar o agendamento.");
      setSalvando(false);
    }
  }

  async function cancelar() {
    setErro("");
    setSalvando(true);
    try {
      await onCancelarAg(atual, status.find(ehCancelado)?.id ?? null);
    } catch (e) {
      setErro(e.message || "Não foi possível cancelar o agendamento.");
      setConfirmando(false);
      setSalvando(false);
    }
  }

  return (
    <div className="fe-fundo" onMouseDown={(e) => e.target === e.currentTarget && !salvando && onFechar()}>
      <div className="fe-modal fa-modal" role="dialog" aria-modal="true" aria-labelledby="fa-titulo">
        <div className="fe-topo">
          <h2 id="fa-titulo">{resumo.paciente}</h2>
          <button type="button" className="fe-fechar" aria-label="Fechar" onClick={onFechar} disabled={salvando}>
            <LuX />
          </button>
        </div>

        <div className="fe-corpo">
          {carregando && <p className="fe-info">Carregando agendamento...</p>}

          {!carregando && form && (
            <>
              {somenteStatus && (
                <p className="fe-alerta">Esse dia já passou: só o status e as observações podem ser alterados.</p>
              )}

              <div className="fe-grupo">
                <label className="fe-rotulo" htmlFor="fa-status">
                  Status
                </label>
                {statusEditaveis.length > 0 ? (
                  <select id="fa-status" className="fe-campo" value={form.idStatus} onChange={set("idStatus")}>
                    {!form.idStatus && <option value="">Selecione</option>}
                    {statusEditaveis.map((s) => (
                      <option key={s.id} value={s.id}>
                        {nomeDe(s)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <>
                    <input id="fa-status" className="fe-campo" value={atual.status ?? resumo.status ?? ""} disabled readOnly />
                    <p className="fe-alerta">
                      A API não devolveu a lista de status (GET /api/agendamentos/opcoes), por isso não dá para trocar.
                    </p>
                  </>
                )}
              </div>

              <div className="fa-duas">
                <div className="fe-grupo">
                  <label className="fe-rotulo" htmlFor="fa-data">
                    Data
                  </label>
                  <input
                    id="fa-data"
                    type="date"
                    className="fe-campo"
                    value={form.data}
                    onChange={set("data")}
                    disabled={somenteStatus}
                  />
                </div>
                <div className="fe-grupo">
                  <label className="fe-rotulo" htmlFor="fa-hora">
                    Horário
                  </label>
                  <input
                    id="fa-hora"
                    type="time"
                    className="fe-campo"
                    value={form.hora}
                    onChange={set("hora")}
                    disabled={somenteStatus}
                  />
                </div>
              </div>

              <div className="fe-grupo">
                <label className="fe-rotulo" htmlFor="fa-prof">
                  Médico
                </label>
                <select
                  id="fa-prof"
                  className="fe-campo"
                  value={form.idProfissional}
                  onChange={set("idProfissional")}
                  disabled={somenteStatus || travarProfissional}
                >
                  {!travarProfissional && <option value="">Sem médico</option>}
                  {profissionais.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                      {p.especialidade ? ` · ${p.especialidade}` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="fe-grupo">
                <label className="fe-rotulo" htmlFor="fa-proc">
                  Procedimento
                </label>
                <select id="fa-proc" className="fe-campo" value={form.idProcedimento} onChange={set("idProcedimento")}>
                  {!form.idProcedimento && <option value="">Selecione</option>}
                  {procedimentos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {nomeDe(p)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="fe-grupo">
                <label className="fe-rotulo" htmlFor="fa-obs">
                  Observações
                </label>
                <textarea
                  id="fa-obs"
                  className="fe-campo fe-area"
                  value={form.observacoes}
                  onChange={set("observacoes")}
                />
              </div>

              <p className="fe-info">O horário final é calculado pela duração do procedimento.</p>
            </>
          )}

          {erro && <div className="fd-erro-modal">{erro}</div>}
        </div>

        <div className="fe-rodape fa-rodape">
          {!confirmando ? (
            <>
              <button
                type="button"
                className="fe-btn fa-cancelar"
                onClick={() => setConfirmando(true)}
                disabled={!atual || salvando}
              >
                Cancelar agendamento
              </button>
              <span className="fa-espaco" />
              <button type="button" className="fe-btn" onClick={onFechar} disabled={salvando}>
                Fechar
              </button>
              <button type="button" className="fe-btn primario" onClick={salvar} disabled={!form || salvando}>
                {salvando ? "Salvando..." : "Salvar alterações"}
              </button>
            </>
          ) : (
            <>
              <span className="fa-confirma">Cancelar o agendamento de {resumo.paciente}?</span>
              <button type="button" className="fe-btn" onClick={() => setConfirmando(false)} disabled={salvando}>
                Voltar
              </button>
              <button type="button" className="fe-btn perigo" onClick={cancelar} disabled={salvando}>
                {salvando ? "Cancelando..." : "Sim, cancelar"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default EditarAgendamentoModal;