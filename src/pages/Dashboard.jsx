import { useEffect, useRef, useState } from "react";
import Folha from "../components/Folha";
import { useToast } from "../components/toastContext";
import { obterProducao } from "../services/dashboardService";
import "./Dashboard.css";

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
  porDia: [],
  porGrupo: [],
  porOperador: [],
};

const LINHAS_VISIVEIS = 10; // a partir daqui a lista ganha rolagem (ver Dashboard.css)

// O que sobra das marcações sem desfecho (atendida, falta ou cancelada)
function emAberto(item) {
  return Math.max(0, item.marcacoes - item.atendimentos - item.faltas - item.cancelamentos);
}

// Partes de uma marcação, na ordem em que são empilhadas nos gráficos
function partes(item) {
  return [
    { classe: "atend", rotulo: "atendidas", valor: item.atendimentos },
    { classe: "falta", rotulo: "faltas", valor: item.faltas },
    { classe: "cancel", rotulo: "canceladas", valor: item.cancelamentos },
    { classe: "aberto", rotulo: "em aberto", valor: emAberto(item) },
  ];
}

function descrever(nome, item) {
  const detalhe = partes(item).map((p) => `${p.valor} ${p.rotulo}`).join(", ");
  return `${nome}: ${item.marcacoes} marcações (${detalhe})`;
}

function pct(parte, total) {
  if (!total) return "0%";
  return `${((parte / total) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

// Barra horizontal: o comprimento é o total de marcações, as cores são a divisão dele
function Barra({ nome, item, max }) {
  return (
    <span className="barra" role="img" aria-label={descrever(nome, item)} title={descrever(nome, item)}>
      <span className="barra-cheia" style={{ width: `${(item.marcacoes / max) * 100}%` }}>
        {partes(item).map((p) => (
          <span key={p.classe} className={`seg ${p.classe}`} style={{ flexGrow: p.valor }} />
        ))}
      </span>
    </span>
  );
}

function Legenda() {
  return (
    <div className="legenda">
      <span><i className="atend" />Atendidas</span>
      <span><i className="falta" />Faltas</span>
      <span><i className="cancel" />Canceladas</span>
      <span><i className="aberto" />Em aberto</span>
    </div>
  );
}

// Filtro por status do gráfico de profissionais. Conjunto vazio = todos.
const STATUS_FILTRO = [
  { classe: "atend", rotulo: "Atendidas" },
  { classe: "falta", rotulo: "Faltas" },
  { classe: "cancel", rotulo: "Canceladas" },
  { classe: "aberto", rotulo: "Em aberto" },
];

function FiltroStatus({ selecionados, onMudar }) {
  function alternarStatus(classe) {
    const novo = new Set(selecionados);
    if (novo.has(classe)) novo.delete(classe);
    else novo.add(classe);
    // marcar os quatro é o mesmo que "Todos"
    onMudar(novo.size === STATUS_FILTRO.length ? new Set() : novo);
  }

  return (
    <div className="status-filtro" role="group" aria-label="Filtrar por status">
      <button type="button" aria-pressed={selecionados.size === 0} onClick={() => onMudar(new Set())}>
        Todos
      </button>
      {STATUS_FILTRO.map((s) => (
        <button
          type="button"
          key={s.classe}
          aria-pressed={selecionados.has(s.classe)}
          onClick={() => alternarStatus(s.classe)}
        >
          <i className={s.classe} />
          {s.rotulo}
        </button>
      ))}
    </div>
  );
}

const partesVisiveis = (item, selecionados) =>
  partes(item).filter((p) => selecionados.size === 0 || selecionados.has(p.classe));

const somar = (lista) => lista.reduce((total, p) => total + p.valor, 0);

// Colunas por semana, com eixo e o total logo acima de cada coluna
function GraficoSemanal({ semanas }) {
  // Mostra sempre pelo menos 5 semanas, para as colunas não mudarem de lugar a cada clique
  const ultima = Math.max(5, ...semanas.map((s) => Number(s.semana)));
  const completas = Array.from({ length: ultima }, (_, i) => {
    const achada = semanas.find((s) => Number(s.semana) === i + 1);
    return achada ?? { semana: i + 1, marcacoes: 0, atendimentos: 0, cancelamentos: 0, faltas: 0 };
  });

  // Topo do eixo arredondado para múltiplo de 4, assim as linhas caem em números inteiros
  const teto = Math.max(4, Math.ceil(Math.max(0, ...completas.map((s) => s.marcacoes)) / 4) * 4);

  return (
    <div className="grafico">
      <div className="grafico-eixo" aria-hidden="true">
        {[4, 3, 2, 1, 0].map((n) => (
          <span key={n} style={{ bottom: `${n * 25}%` }}>{(teto / 4) * n}</span>
        ))}
      </div>

      <div className="grafico-area">
        {completas.map((s) => (
          <div className="semana" key={s.semana}>
            <div
              className="semana-barra"
              style={{ height: `${(s.marcacoes / teto) * 100}%` }}
              role="img"
              aria-label={descrever(`Semana ${s.semana}`, s)}
              title={descrever(`Semana ${s.semana}`, s)}
            >
              <span className="semana-total">{s.marcacoes}</span>
              <div className="semana-pilha">
                {partes(s).map((p) => (
                  <span key={p.classe} className={`seg ${p.classe}`} style={{ flexGrow: p.valor }} />
                ))}
              </div>
            </div>
            <span className="semana-nome">Sem {s.semana}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// Uma coluna para cada dia do mês, com os 3 dias de maior movimento em destaque
function GraficoDiario({ dias, ano, mes }) {
  const totalDias = new Date(ano, mes + 1, 0).getDate();
  const completos = Array.from({ length: totalDias }, (_, i) => {
    const achado = dias.find((d) => Number(d.dia) === i + 1);
    return achado ?? { dia: i + 1, marcacoes: 0, atendimentos: 0, cancelamentos: 0, faltas: 0 };
  });

  const maximo = Math.max(1, ...completos.map((d) => d.marcacoes));
  const maiores = completos
    .filter((d) => d.marcacoes > 0)
    .sort((a, b) => b.marcacoes - a.marcacoes || a.dia - b.dia)
    .slice(0, 3);
  const destaque = new Set(maiores.map((d) => Number(d.dia)));
  const data = (dia) =>
    new Date(ano, mes, dia).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" });

  if (maiores.length === 0) return <p className="dash-vazio">Nenhuma marcação no período.</p>;

  return (
    <>
      <ol className="dias-top">
        {maiores.map((d) => (
          <li key={d.dia}>
            {data(Number(d.dia))} <b>{d.marcacoes}</b>
          </li>
        ))}
      </ol>

      <div className="dias">
        {completos.map((d) => {
          const n = Number(d.dia);
          const texto = descrever(data(n), d);
          return (
            <div className="dia" key={n} role="img" aria-label={texto} title={texto}>
              <span
                className={`dia-barra ${destaque.has(n) ? "top" : ""}`}
                style={{ height: `${(d.marcacoes / maximo) * 100}%` }}
              />
              {(n === 1 || n % 5 === 0) && <span className="dia-nome">{n}</span>}
            </div>
          );
        })}
      </div>
    </>
  );
}

function Dashboard() {
  const toast = useToast();

  const [mesValor, setMesValor] = useState(MESES[0].valor);
  const [selecionado, setSelecionado] = useState(null); // id do profissional que filtra a tela
  const [statusSel, setStatusSel] = useState(() => new Set()); // vazio = todos os status
  const [dados, setDados] = useState(null); // resposta exibida; "de" e "mes" = filtro para o qual foi pedida
  const [lista, setLista] = useState([]); // profissionais do período, sempre sem filtro
  const [carregando, setCarregando] = useState(true);
  const cache = useRef(new Map()); // respostas já recebidas, para o clique repetido ser imediato

  // Recarrega quando o período ou o profissional muda. Quando o Master troca o grupo no topo,
  // o Layout remonta esta tela e ela carrega de novo sozinha.
  useEffect(() => {
    const m = MESES.find((x) => x.valor === mesValor);
    const chave = `${mesValor}:${selecionado}`;
    const salvo = cache.current.get(chave);
    let cancelado = false;

    // Mostra o que já está guardado e atualiza por trás
    if (salvo) {
      setDados(salvo);
      if (selecionado === null) setLista(salvo.porProfissional);
    }
    setCarregando(true);

    obterProducao({ ano: m.ano, mes: m.mes, idProfissional: selecionado })
      .then((r) => {
        if (cancelado) return;
        const novo = { ...r, de: selecionado, mes: mesValor };
        cache.current.set(chave, novo);
        setDados(novo);
        if (selecionado === null) setLista(r.porProfissional);
      })
      .catch((err) => {
        if (cancelado) return;
        toast.erro(err.message);
        if (salvo) return; // mantém os últimos números bons
        // Evita ficar preso em "Carregando..." quando a API falha
        setDados({ ...VAZIO, de: selecionado, mes: mesValor, falhou: true });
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
  const pronto = !!dados && dados.de === selecionado && dados.mes === mesValor;
  const deId = dados?.de ?? null;
  const profDados = lista.find((p) => p.id === deId) ?? null;
  const profSel = lista.find((p) => p.id === selecionado) ?? null;

  // A API filtrou? Se o total devolvido não bate com o do profissional na lista, ela ignorou o filtro.
  const apiFiltrou = !dados || deId === null || !profDados || dados.resumo.marcacoes === profDados.marcacoes;

  // Os cards respondem ao clique na hora, com os números que já vêm na lista,
  // sem esperar a API. Quando a resposta chega, passam a usar os dados dela.
  let resumo = null;
  if (dados) {
    if (!pronto && profSel) resumo = profSel;
    else resumo = apiFiltrou ? dados.resumo : profDados;
  }

  const semDados = !!dados && deId === null && dados.resumo.marcacoes === 0;
  // Mês dos dados que estão na tela ("ano-mês", com o mês começando em 0)
  const [anoExibido, mesExibido] = (dados?.mes ?? mesValor).split("-").map(Number);
  const maxProf = Math.max(1, ...lista.map((p) => somar(partesVisiveis(p, statusSel))));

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

  const cards = resumo && [
    { cor: "azul", rotulo: "Marcações", valor: resumo.marcacoes, sub: `${emAberto(resumo)} em aberto` },
    { cor: "verde", rotulo: "Atendimentos", valor: resumo.atendimentos },
    { cor: "vermelho", rotulo: "Cancelamentos", valor: resumo.cancelamentos },
    { cor: "amarelo", rotulo: "Faltas", valor: resumo.faltas },
  ];

  return (
    <Folha
      titulo="Dashboard"
      subtitulo="Produção da clínica: marcações, atendimentos e cancelamentos"
      acoes={filtros}
    >
      {!dados && <p className="dash-vazio">Carregando...</p>}

      {semDados && <p className="dash-vazio">Nenhuma marcação no período selecionado.</p>}

      {dados && !semDados && (
        <div aria-busy={carregando}>
          {/* A faixa ocupa o mesmo espaço com ou sem filtro, para a tela não pular ao clicar */}
          <div className={`dash-filtro-ativo ${selecionado !== null ? "ativo" : ""}`} role="status">
            {selecionado !== null ? (
              <>
                <span>
                  Filtrando por <b>{profSel?.nome}</b>
                </span>
                <button type="button" onClick={() => setSelecionado(null)}>
                  Limpar filtro
                </button>
              </>
            ) : (
              <span>Clique em um profissional para filtrar o dashboard.</span>
            )}
          </div>

          <div className="dash-kpis">
            {cards.map((c) => (
              <div className={`kpi ${c.cor}`} key={c.cor}>
                {/* a key com o valor refaz a animação quando o número muda */}
                <span className="kpi-numero" key={c.valor}>{c.valor}</span>
                <span className="kpi-rotulo">{c.rotulo}</span>
                <span className="kpi-sub">{c.sub ?? `${pct(c.valor, resumo.marcacoes)} das marcações`}</span>
              </div>
            ))}
          </div>

          <div className="dash-grid">
            {/* ---------- Por profissional (clicável) ---------- */}
            <section className="dash-card">
              <h2>Produção por profissional</h2>
              <FiltroStatus selecionados={statusSel} onMudar={setStatusSel} />

              <div
                className="prof-lista profissionais"
                role="group"
                aria-label="Profissionais. Escolha um para filtrar o dashboard."
              >
                {lista.length === 0 && <p className="dash-vazio">Nenhum profissional no período.</p>}

                {lista.map((p) => {
                  const ativo = selecionado === p.id;
                  const visiveis = partesVisiveis(p, statusSel);
                  const total = somar(visiveis);
                  return (
                    <button
                      type="button"
                      key={p.id}
                      className={`prof ${ativo ? "sel" : ""}`}
                      aria-pressed={ativo}
                      onClick={() => alternar(p.id)}
                    >
                      <span className="prof-nome">
                        <strong>{p.nome}</strong>
                        <small>{pct(p.atendimentos, p.marcacoes)} atendidas</small>
                      </span>
                      <span className="prof-barra" aria-hidden="true">
                        {visiveis.map(
                          (v) =>
                            v.valor > 0 && (
                              <span
                                key={v.classe}
                                className={`seg ${v.classe}`}
                                style={{ width: `${(v.valor / maxProf) * 100}%` }}
                                title={`${v.valor} ${v.rotulo}`}
                              />
                            )
                        )}
                      </span>
                      <b className="prof-total">{total}</b>
                      <span className="prof-numeros">
                        {visiveis.map((v) => (
                          <span key={v.classe}>
                            <i className={v.classe} />
                            {v.rotulo} {v.valor}
                          </span>
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>

              {lista.length > LINHAS_VISIVEIS && (
                <p className="dash-sub">{lista.length} profissionais: role a lista para ver os demais.</p>
              )}
            </section>

            {/* ---------- Por semana e por dia (acompanham a rolagem da página) ---------- */}
            <div className="dash-coluna">
              <section className={`dash-card ${pronto ? "" : "atualizando"}`}>
                <h2>Marcações por semana</h2>
                <p className="dash-sub">{profSel?.nome ?? "Todos os profissionais"}</p>

                {dados.falhou ? (
                  <p className="dash-vazio">Não foi possível carregar os dados.</p>
                ) : !apiFiltrou ? (
                  <p className="dash-vazio">Indisponível para o filtro por profissional.</p>
                ) : (
                  <>
                    <GraficoSemanal semanas={dados.porSemana} />
                    <Legenda />
                  </>
                )}
              </section>

              <section className={`dash-card ${pronto ? "" : "atualizando"}`}>
  <h2>Dias com mais marcações</h2>
  <p className="dash-sub">
    {profSel?.nome ?? "Todos os profissionais"} · mês inteiro
  </p>

  {dados.falhou ? (
    <p className="dash-vazio">Não foi possível carregar os dados.</p>
  ) : !apiFiltrou ? (
    <p className="dash-vazio">Indisponível para o filtro por profissional.</p>
  ) : !dados.porDia ? (
    <p className="dash-vazio">
      <span className="spinner-carregando" />
      Carregando
    </p>
  ) : (
    <GraficoDiario
      dias={dados.porDia}
      ano={anoExibido}
      mes={mesExibido}
    />
  )}
</section>
</div>
</div>

          {/* ---------- Desempenho: filiais (Master) ou operadores (Supervisor) ---------- */}
          {modoRank && apiFiltrou && (
            <section className={`dash-card dash-rank ${pronto ? "" : "atualizando"}`}>
              <h2>{modoRank === "filial" ? "Desempenho por filial" : "Desempenho dos operadores"}</h2>
              <p className="dash-sub">
                {modoRank === "filial"
                  ? "Comparativo do período: quem está produzindo mais (atendimentos concluídos)"
                  : "Produção de cada operador do grupo no período"}
              </p>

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
                    <div>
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