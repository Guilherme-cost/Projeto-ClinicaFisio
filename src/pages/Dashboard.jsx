import { useEffect, useState } from "react";
import Folha from "../components/Folha";
import { useToast } from "../components/toastContext";
import { obterProducao } from "../services/dashboardService";
import "./Dashboard.css";
import "./Dashboard.extra.css";

// Últimos 6 meses, do mais recente para o mais antigo
function gerarMeses() {
  const hoje = new Date();
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
    return {
      valor: `${d.getFullYear()}-${d.getMonth()}`,
      ano: d.getFullYear(),
      mes: d.getMonth(),
      rotulo: d.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }),
    };
  });
}

const MESES = gerarMeses();

const VAZIO = {
  resumo: { marcacoes: 0, agendados: 0, atendimentos: 0, cancelamentos: 0, faltas: 0 },
  porProfissional: [],
  porSemana: [],
  porGrupo: [],
  porOperador: [],
};

const LINHAS_VISIVEIS = 10; // a partir daqui a lista ganha rolagem (ver Dashboard.extra.css)

function pct(parte, total) {
  if (!total) return "0%";
  return `${((parte / total) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

// Barra empilhada de atendimentos, faltas e cancelamentos (usada na lista e no desempenho)
function Barra({ nome, item, max }) {
  return (
    <div
      className="barra"
      role="img"
      aria-label={`${nome}: ${item.atendimentos} atendimentos, ${item.cancelamentos} cancelamentos, ${item.faltas} faltas`}
    >
      <div className="seg atend" style={{ width: `${(item.atendimentos / max) * 100}%` }} />
      <div className="seg falta" style={{ width: `${(item.faltas / max) * 100}%` }} />
      <div className="seg cancel" style={{ width: `${(item.cancelamentos / max) * 100}%` }} />
    </div>
  );
}

function Legenda({ atendimentos = "Atendimentos", cancelamentos = "Cancelamentos" }) {
  return (
    <div className="legenda">
      <span><i className="atend" />{atendimentos}</span>
      <span><i className="falta" />Faltas</span>
      <span><i className="cancel" />{cancelamentos}</span>
    </div>
  );
}

function Dashboard() {
  const toast = useToast();

  const [mesValor, setMesValor] = useState(MESES[0].valor);
  const [selecionado, setSelecionado] = useState(null); // id do profissional que filtra a tela
  const [dados, setDados] = useState(null); // resposta atual; "de" = para qual filtro ela foi pedida
  const [lista, setLista] = useState([]); // profissionais do período, sempre sem filtro
  const [carregando, setCarregando] = useState(true);

  // Recarrega quando o período ou o profissional muda. Quando o Master troca o grupo no topo,
  // o Layout remonta esta tela e ela carrega de novo sozinha.
  useEffect(() => {
    const m = MESES.find((x) => x.valor === mesValor);
    let cancelado = false;

    setCarregando(true);
    obterProducao({ ano: m.ano, mes: m.mes, idProfissional: selecionado })
      .then((r) => {
        if (cancelado) return;
        setDados({ ...r, de: selecionado });
        if (selecionado === null) setLista(r.porProfissional);
      })
      .catch((err) => {
        if (cancelado) return;
        toast.erro(err.message);
        // Evita ficar preso em "Carregando..." quando a API falha
        setDados({ ...VAZIO, de: selecionado });
        if (selecionado === null) setLista([]);
      })
      .finally(() => {
        if (!cancelado) setCarregando(false);
      });

    return () => {
      cancelado = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mesValor, selecionado]);

  function mudarMes(valor) {
    setMesValor(valor);
    setSelecionado(null); // a lista de profissionais muda com o período
  }

  const alternar = (id) => setSelecionado((atual) => (atual === id ? null : id));

  const filtros = (
    <label className="dash-filtro">
      Período
      <select value={mesValor} onChange={(e) => mudarMes(e.target.value)}>
        {MESES.map((m) => (
          <option key={m.valor} value={m.valor}>{m.rotulo}</option>
        ))}
      </select>
    </label>
  );

  // ---------- Dados derivados ----------
  // Tudo é calculado a partir do filtro para o qual "dados" foi pedido (dados.de), e não do clique
  // mais recente: assim, enquanto a nova resposta carrega, a tela não "pisca" em estado inconsistente.
  const deId = dados?.de ?? null;
  const profDados = lista.find((p) => p.id === deId) ?? null;
  const nomeSelecionado = lista.find((p) => p.id === selecionado)?.nome ?? "";

  // A API filtrou? Se o total devolvido não bate com o do profissional na lista, ela ignorou o filtro.
  const apiFiltrou = !dados || deId === null || !profDados || dados.resumo.marcacoes === profDados.marcacoes;

  // Se a API não filtrou, os cards usam os números do profissional que já vêm na lista
  const resumo = !dados ? null : apiFiltrou ? dados.resumo : profDados;

  const semDados = !!dados && deId === null && dados.resumo.marcacoes === 0;

  const maxProf = Math.max(1, ...lista.map((p) => p.marcacoes));
  const maxSemana = Math.max(1, ...(dados?.porSemana ?? []).map((s) => s.marcacoes));
  const ALTURA = 150; // altura das colunas do gráfico semanal, em px

  // Desempenho: filiais (Master em "Todos os grupos") ou operadores (um único grupo)
  const grupos = dados?.porGrupo ?? [];
  const operadores = dados?.porOperador ?? [];
  const modoRank = grupos.length > 0 ? "filial" : operadores.length > 0 ? "operador" : null;
  const itensRank = (modoRank === "filial" ? grupos : operadores)
    .slice()
    .sort(
      (a, b) =>
        b.atendimentos - a.atendimentos || b.marcacoes - a.marcacoes || a.nome.localeCompare(b.nome, "pt-BR")
    );
  const maxRank = Math.max(1, ...itensRank.map((i) => i.marcacoes));

  return (
    <Folha
      titulo="Dashboard"
      subtitulo="Produção da clínica: marcações, atendimentos e cancelamentos"
      acoes={filtros}
    >
      {!dados && <p className="dash-vazio">Carregando...</p>}

      {semDados && <p className="dash-vazio">Nenhuma marcação no período selecionado.</p>}

      {dados && !semDados && (
        <div className={carregando ? "dash-carregando" : undefined} aria-busy={carregando}>
          {selecionado !== null && (
            <div className="dash-filtro-ativo" role="status">
              <span>
                Filtrando por <b>{nomeSelecionado}</b>
              </span>
              <button type="button" onClick={() => setSelecionado(null)}>
                Limpar filtro
              </button>
            </div>
          )}

          {!apiFiltrou && (
            <p className="dash-nota">
              Os cards mostram os números do profissional. A evolução semanal e o desempenho ainda não estão
              disponíveis para esse filtro.
            </p>
          )}

          {/* ---------- Cards ---------- */}
          <div className="dash-kpis">
            <div className="kpi azul">
              <span className="kpi-numero">{resumo.marcacoes}</span>
              <span className="kpi-rotulo">Marcações</span>
              <span className="kpi-sub">no período</span>
            </div>
            <div className="kpi verde">
              <span className="kpi-numero">{resumo.atendimentos}</span>
              <span className="kpi-rotulo">Atendimentos</span>
              <span className="kpi-sub">{pct(resumo.atendimentos, resumo.marcacoes)} das marcações</span>
            </div>
            <div className="kpi vermelho">
              <span className="kpi-numero">{resumo.cancelamentos}</span>
              <span className="kpi-rotulo">Cancelamentos</span>
              <span className="kpi-sub">{pct(resumo.cancelamentos, resumo.marcacoes)} das marcações</span>
            </div>
            <div className="kpi amarelo">
              <span className="kpi-numero">{resumo.faltas}</span>
              <span className="kpi-rotulo">Faltas</span>
              <span className="kpi-sub">{pct(resumo.faltas, resumo.marcacoes)} das marcações</span>
            </div>
          </div>

          <div className="dash-grid">
            {/* ---------- Por profissional (clicável) ---------- */}
            <section className="dash-card">
              <h2>Produção por profissional</h2>

              <div
                className="prof-lista"
                role="group"
                aria-label="Profissionais. Escolha um para filtrar o dashboard."
              >
                {lista.length === 0 && <p className="dash-vazio">Nenhum profissional no período.</p>}

                {lista.map((p) => {
                  const ativo = selecionado === p.id;
                  return (
                    <div
                      key={p.id}
                      className={`prof prof-btn ${ativo ? "sel" : ""}`}
                      role="button"
                      tabIndex={0}
                      aria-pressed={ativo}
                      title={ativo ? "Clique para limpar o filtro" : "Clique para filtrar o dashboard por este profissional"}
                      onClick={() => alternar(p.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          alternar(p.id);
                        }
                      }}
                    >
                      <div className="prof-topo">
                        <strong>{p.nome}</strong>
                        <span>
                          {p.atendimentos} atend. ·{" "}
                          <span className="txt-vermelho">{p.cancelamentos} cancel.</span> ·{" "}
                          <span className="txt-amarelo">{p.faltas} faltas</span>
                        </span>
                      </div>
                      <Barra nome={p.nome} item={p} max={maxProf} />
                    </div>
                  );
                })}
              </div>

              {lista.length > LINHAS_VISIVEIS && (
                <p className="dash-sub">{lista.length} profissionais: role a lista para ver os demais.</p>
              )}

              <Legenda />
            </section>

            {/* ---------- Por semana ---------- */}
            <section className="dash-card">
              <h2>
                Marcações por semana
                {profDados && <small className="dash-sub">{profDados.nome}</small>}
              </h2>

              {!apiFiltrou ? (
                <p className="dash-vazio">Indisponível para o filtro por profissional.</p>
              ) : (
                <>
                  <div className="semanas">
                    {dados.porSemana.map((s) => (
                      <div className="semana" key={s.semana}>
                        <span className="semana-total">{s.marcacoes}</span>
                        <div
                          className="coluna"
                          style={{ height: ALTURA }}
                          role="img"
                          aria-label={`Semana ${s.semana}: ${s.atendimentos} atendidas, ${s.faltas} faltas, ${s.cancelamentos} canceladas`}
                        >
                          <div className="seg cancel" style={{ height: (s.cancelamentos / maxSemana) * ALTURA }} />
                          <div className="seg falta" style={{ height: (s.faltas / maxSemana) * ALTURA }} />
                          <div className="seg atend" style={{ height: (s.atendimentos / maxSemana) * ALTURA }} />
                        </div>
                        <span className="semana-nome">Sem {s.semana}</span>
                      </div>
                    ))}
                  </div>

                  <Legenda atendimentos="Atendidas" cancelamentos="Canceladas" />
                </>
              )}
            </section>
          </div>

          {/* ---------- Desempenho: filiais (Master) ou operadores (Supervisor) ---------- */}
          {modoRank && apiFiltrou && (
            <section className="dash-card dash-rank">
              <h2>
                {modoRank === "filial" ? "Desempenho por filial" : "Desempenho dos operadores"}
                <small className="dash-sub">
                  {modoRank === "filial"
                    ? "Comparativo do período: quem está produzindo mais (atendimentos concluídos)"
                    : "Produção de cada operador do grupo no período"}
                </small>
              </h2>

              <div
                className="prof-lista"
                role="list"
                tabIndex={itensRank.length > LINHAS_VISIVEIS ? 0 : undefined}
                aria-label={modoRank === "filial" ? "Ranking de filiais" : "Ranking de operadores"}
              >
                {itensRank.map((i, pos) => (
                  <div className={`rank ${pos === 0 ? "top" : ""}`} role="listitem" key={i.id ?? i.nome}>
                    <span className="rank-pos" aria-label={`${pos + 1}º lugar`}>
                      {pos + 1}º
                    </span>
                    <div className="rank-corpo">
                      <div className="prof-topo">
                        <span>
                          <strong>{i.nome}</strong>
                          {modoRank === "filial" && i.empresa && <small className="dash-sub">{i.empresa}</small>}
                        </span>
                        <span>
                          {i.atendimentos} atend. ({pct(i.atendimentos, i.marcacoes)}) ·{" "}
                          <span className="txt-vermelho">{i.cancelamentos} cancel.</span> ·{" "}
                          <span className="txt-amarelo">{i.faltas} faltas</span>
                        </span>
                      </div>
                      <Barra nome={i.nome} item={i} max={maxRank} />
                    </div>
                  </div>
                ))}
              </div>

              <Legenda />
            </section>
          )}
        </div>
      )}
    </Folha>
  );
}

export default Dashboard;