import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import "./FilaDia.acessibilidade.css";
import { LuBan, LuCheck, LuChevronLeft, LuChevronRight, LuPlus, LuSearch } from "react-icons/lu";
import Folha from "../components/Folha";
import EditarAgendamentoModal from "../components/EditarAgendamentoModal";
import NovoAgendamentoModal from "../components/NovoAgendamentoModal";
import { useToast } from "../components/toastContext";
import { useAuth } from "../contexts/AuthContext";
import { ehProfissional, podeCriarFila } from "../config/permissoes";
import { diaPermiteFilaAutomatica } from "../config/filaPadrao";
import { ehMaster, useEscopo } from "../services/escopo";
import {
  alocarAgendamento,
  atualizarAgendamento,
  cancelarAgendamento,
  criarAgendamento,
  listarOpcoesAgendamento,
  listarPacientes,
  listarProfissionais,
  montarFilaDoDia,
  obterFila,
} from "../services/filaDiaService";
import { horaParaMin, hojeSP, minParaHora, rotuloDia, rotuloDuracao, somarDiasISO } from "../utils/relogioSP";
import "./Pacientes.css"; // reaproveita o visual dos modais
import "./FilaDia.css";
import "./FilaDia.visual.css";

const STATUS = {
  Agendado: { rotulo: "Agendado", classe: "agendado" },
  Confirmado: { rotulo: "Confirmado", classe: "confirmado" },
  Aguardando: { rotulo: "Aguardando", classe: "aguardando" },
  EmAtendimento: { rotulo: "Em atendimento", classe: "atendimento" },
  Concluido: { rotulo: "Concluído", classe: "concluido" },
  Faltou: { rotulo: "Faltou", classe: "faltou" }, // conferir o nome exato do status na API
  Atrasado: { rotulo: "Atrasado", classe: "atrasado" },
};

// Só estes status podem ser movidos por arraste (conferir a regra com a API)
const PODE_ARRASTAR = new Set(["Agendado", "Confirmado", "Aguardando"]);

// Coluna com este número de horários (ou mais) ganha rolagem própria
const LIMITE_ROLAGEM = 10;

// Os contadores vêm de "resumo" e se sobrepõem (atrasado também conta em aguardando): não somar.
const CONTADORES = [
  { chave: "atrasados", rotulo: "Atrasados", classe: "atrasado" },
  { chave: "emAtendimento", rotulo: "Em atendimento", classe: "atendimento" },
  { chave: "concluidos", rotulo: "Concluídos", classe: "concluido" },
  { chave: "aguardando", rotulo: "Aguardando", classe: "aguardando" },
  { chave: "encaixes", rotulo: "Encaixes", classe: "encaixe" },
  { chave: "faltas", rotulo: "Faltas", classe: "faltou" },
];

const normalizar = (t) =>
  String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

// "2026-11-30T08:05:00" ou "08:05" -> "08:05"
const horaDe = (v) => {
  const t = String(v ?? "");
  const m = t.match(/(\d{2}:\d{2})/);
  return m ? m[1] : t;
};

// Só para exibir o "até HH:mm" (a grade em si vem pronta da API)
const fimDoHorario = (hora, minutos) => minParaHora(horaParaMin(hora) + minutos);

// A etiqueta mostra sempre o status real; "Atrasado" é um aviso a mais, não substitui o status.
function statusExibido(a) {
  return STATUS[a.status] ?? { rotulo: String(a.status ?? "—"), classe: "agendado" };
}

const estaAtrasado = (a) => a.atrasado && PODE_ARRASTAR.has(a.status);

// Minutos desde 00:00 no horário de São Paulo
const agoraEmMin = () => {
  const texto = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
  const [h, m] = texto.split(":").map(Number);
  return (h % 24) * 60 + m;
};

// Junta os horários livres seguidos em um bloco só ("espaço ocioso"); agendamentos ficam sozinhos.
// Um intervalo (almoço) quebra o bloco, porque os horários deixam de ser consecutivos.
function agruparHorarios(horarios, minutos) {
  const blocos = [];
  let atual = null;

  for (const h of horarios) {
    if (h.livre || !h.agendamento) {
      const ultima = atual?.horas[atual.horas.length - 1];
      const colado = atual && horaParaMin(h.hora) - horaParaMin(ultima) === minutos;
      if (colado) {
        atual.horas.push(h.hora);
      } else {
        atual = { tipo: "livre", horas: [h.hora] };
        blocos.push(atual);
      }
    } else {
      atual = null;
      blocos.push({ tipo: "ag", h });
    }
  }
  return blocos;
}

// Profissionais para quem a fila pode ser montada / que aparecem na troca de médico.
// Profissional comum: só ele mesmo (ele pode não ter acesso à lista, então cai no próprio cadastro).
async function profissionaisParaFila(usuario, soProprio) {
  let lista = [];
  try {
    lista = await listarProfissionais();
  } catch (e) {
    if (!soProprio) throw e;
  }

  if (soProprio) {
    lista = lista.filter((p) => p.id === usuario.idProfissional);
    if (lista.length === 0) {
      lista = [{ id: usuario.idProfissional, nome: usuario.nome, especialidade: "", expediente: null }];
    }
  }
  return lista;
}

function Etiqueta({ classe, children }) {
  return (
    <span className={`fd-badge ${classe}`}>
      <i />
      {children}
    </span>
  );
}

// Enter/Espaço abrem o cartão (só quando o foco está no próprio cartão)
const teclaAbre = (onAbrir) => (e) => {
  if (e.target !== e.currentTarget) return;
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    onAbrir();
  }
};

// "recebendo": outro cartão está sendo arrastado. Soltar em cima de um horário ocupado não é permitido.
function CartaoAgendamento({
  hora,
  fim,
  a,
  destaque,
  esmaecido,
  recebendo,
  sendoArrastado,
  onArrastar,
  onSoltar,
  onAbrir,
}) {
  const [sobre, setSobre] = useState(false);

  const st = statusExibido(a);
  const atrasado = estaAtrasado(a);
  const movel = !!onArrastar && PODE_ARRASTAR.has(a.status);
  const negando = recebendo && sobre;

  // Ao terminar o arraste, limpa o aviso
  useEffect(() => {
    if (!recebendo) setSobre(false);
  }, [recebendo]);

  return (
    <article
      draggable={movel}
      data-min={horaParaMin(hora)}
      role="button"
      tabIndex={0}
      aria-label={`Abrir agendamento de ${a.paciente} às ${hora}`}
      onClick={() => onAbrir(a)}
      onKeyDown={teclaAbre(() => onAbrir(a))}
      onDragStart={movel ? (e) => onArrastar(e, a.id) : undefined}
      onDragEnd={onSoltar}
      onDragOver={recebendo ? () => setSobre(true) : undefined} // sem preventDefault: o navegador mostra "proibido"
      onDragLeave={recebendo ? () => setSobre(false) : undefined}
      className={`fd-cartao clicavel ${atrasado ? "atrasado" : st.classe} ${destaque ? "destaque" : ""} ${esmaecido ? "esmaecido" : ""} ${
        movel ? "arrastavel" : ""
      } ${sendoArrastado ? "arrastando" : ""} ${recebendo ? "recebe" : ""} ${negando ? "negado-sobre" : ""}`}
    >
      <div className="fd-hora">
        <b>{hora}</b>
        <small>até {fim}</small>
      </div>
      <div className="fd-info">
        <strong>{a.paciente}</strong>
        <span>
          {a.procedimento}
          {a.encaixe ? " · Encaixe" : ""}
        </span>
        {a.chegadaEm && <span>chegou {horaDe(a.chegadaEm)}</span>}
      </div>
      <div className="fd-etiquetas">
        <Etiqueta classe={st.classe}>{st.rotulo}</Etiqueta>
        {atrasado && <Etiqueta classe="atrasado">Atrasado</Etiqueta>}
      </div>
      {negando && (
        <span className="fd-negado-aviso">
          <LuBan aria-hidden="true" /> Horário ocupado · não permitido
        </span>
      )}
    </article>
  );
}

// Horário individual, só aparece durante o arraste. Mostra se pode ou não soltar ali.
function SlotAlvo({ hora, fim, motivo, onSoltar }) {
  const [sobre, setSobre] = useState(false);
  const negado = !!motivo;

  return (
    <div
      data-min={horaParaMin(hora)}
      className={`fd-slot ${negado ? "negado" : "permitido"} ${sobre ? "sobre" : ""}`}
      onDragOver={(e) => {
        setSobre(true);
        if (negado) {
          e.dataTransfer.dropEffect = "none";
          return; // sem preventDefault: o drop é recusado
        }
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
      }}
      onDragLeave={() => setSobre(false)}
      onDrop={(e) => {
        e.preventDefault();
        setSobre(false);
        if (!negado) onSoltar(hora);
      }}
    >
      <div className="fd-hora">
        <b>{hora}</b>
        <small>até {fim}</small>
      </div>
      <span className="fd-slot-texto">
        {negado ? (
          <>
            <LuBan aria-hidden="true" /> {sobre ? `Não permitido · ${motivo}` : motivo}
          </>
        ) : sobre ? (
          <>
            <LuCheck aria-hidden="true" /> Permitido · solte aqui
          </>
        ) : (
          "Soltar neste horário"
        )}
      </span>
    </div>
  );
}

// Espaço ocioso: vários horários livres seguidos viram uma linha só, com o botão de agendar.
// Durante o arraste ele se abre em horários individuais para escolher onde soltar.
function BlocoLivre({ horas, minutos, esmaecido, podeAgendar, arrastando, motivoSlot, onSoltarEm, onNovo }) {
  const inicio = horas[0];
  const fim = fimDoHorario(horas[horas.length - 1], minutos);
  const usaveis = horas.filter((h) => !motivoSlot(h));

  if (arrastando) {
    return (
      <>
        {horas.map((h) => (
          <SlotAlvo key={h} hora={h} fim={fimDoHorario(h, minutos)} motivo={motivoSlot(h)} onSoltar={onSoltarEm} />
        ))}
      </>
    );
  }

  return (
    <div
      className={`fd-livre ${esmaecido ? "esmaecido" : ""}`}
      data-min={horaParaMin(inicio)}
      data-fim={horaParaMin(fim)}
    >
      <div className="fd-hora">
        <b>{inicio}</b>
        <small>até {fim}</small>
      </div>
      <span className="fd-livre-texto">Livre · {rotuloDuracao(horas.length * minutos)}</span>
      {podeAgendar && (
        <button
          type="button"
          className="fd-mais fd-agendar"
          title={usaveis.length ? "Novo agendamento" : "Esses horários já passaram"}
          aria-label={`Novo agendamento entre ${inicio} e ${fim}`}
          disabled={usaveis.length === 0}
          onClick={() => onNovo(usaveis)}
        >
          <LuPlus aria-hidden="true" /> Agendar
        </button>
      )}
    </div>
  );
}

// Paciente sem profissional. Arrastar para um horário livre faz o PUT com o médico escolhido;
// clicar abre a edição (dá para escolher o médico lá também).
function CartaoSemMedico({ s, destaque, esmaecido, sendoArrastado, onArrastar, onSoltar, onAbrir }) {
  const motivo = s.motivo ?? s.procedimento;
  const movel = !!onArrastar;
  return (
    <article
      draggable={movel}
      role="button"
      tabIndex={0}
      aria-label={`Abrir agendamento de ${s.paciente}`}
      onClick={() => onAbrir(s)}
      onKeyDown={teclaAbre(() => onAbrir(s))}
      onDragStart={movel ? (e) => onArrastar(e, s.id) : undefined}
      onDragEnd={onSoltar}
      className={`fd-cartao clicavel semhorario ${movel ? "arrastavel" : ""} ${destaque ? "destaque" : ""} ${
        esmaecido ? "esmaecido" : ""
      } ${sendoArrastado ? "arrastando" : ""}`}
    >
      <div className="fd-info">
        <strong>{s.paciente}</strong>
        <span>
          {motivo}
          {s.chegadaEm ? ` · chegou ${horaDe(s.chegadaEm)}` : ""}
        </span>
      </div>
      <div className="fd-etiquetas">
        <Etiqueta classe="semhorario">Sem horário</Etiqueta>
      </div>
    </article>
  );
}

// "quantidade" = horários da coluna; a partir de LIMITE_ROLAGEM a lista rola dentro da própria coluna.
// "centro" = minutos do dia para centralizar ao abrir (hoje = agora; outros dias = começa no topo).
function Coluna({ titulo, subtitulo, resumo, detalhe, acoes, variante, quantidade = 0, centro = null, children }) {
  const caixa = useRef(null);
  const alvo = useRef(centro); // só vale na montagem: recarregar depois de um arraste não mexe na rolagem
  const rola = quantidade >= LIMITE_ROLAGEM;

  useLayoutEffect(() => {
    const el = caixa.current;
    if (!rola || !el || alvo.current == null) return;

    // Item mais próximo do alvo; um bloco livre que contém o alvo tem distância zero
    let melhor = null;
    let menor = Infinity;
    el.querySelectorAll("[data-min]").forEach((n) => {
      const ini = Number(n.dataset.min);
      const fim = Number(n.dataset.fim ?? ini);
      const d = alvo.current < ini ? ini - alvo.current : alvo.current > fim ? alvo.current - fim : 0;
      if (d < menor) {
        menor = d;
        melhor = n;
      }
    });
    if (!melhor) return;

    const c = el.getBoundingClientRect();
    const r = melhor.getBoundingClientRect();
    el.scrollTop += r.top - c.top - (el.clientHeight - r.height) / 2;
  }, [rola]);

  return (
    <section className={`fd-coluna ${variante ?? ""} ${rola ? "com-rolagem" : ""}`}>
      <header>
        <h2>
          {titulo}
          {subtitulo && <small className="fd-espec">{subtitulo}</small>}
        </h2>
        {resumo && <span>{resumo}</span>}
        {acoes}
        {detalhe && <small className="fd-expediente">{detalhe}</small>}
      </header>
      <div className="fd-itens" ref={caixa}>
        {children}
      </div>
    </section>
  );
}

function FilaDia() {
  const toast = useToast();
  const { usuario } = useAuth();
  const soProprio = ehProfissional(usuario); // Profissional: uma coluna só, sem busca, sem "+" e sem "Sem médico"

  const escopo = useEscopo();
  const semGrupo = ehMaster() && !escopo.idGrupo; // Master sem grupo escolhido: não chama a API

  const [data, setData] = useState(() => hojeSP());
  const [fila, setFila] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [busca, setBusca] = useState("");

  const [novoAg, setNovoAg] = useState(null); // { pacientes, procedimentos, prof, horarios }
  const [abrindoNovoAg, setAbrindoNovoAg] = useState(false);
  const [editando, setEditando] = useState(null); // { resumo, hora, idProfissional, procedimentos, status, profissionais }
  const [abrindoEdicao, setAbrindoEdicao] = useState(false);

  const [idArrastando, setIdArrastando] = useState(null); // agendamento sendo arrastado
  const [movendo, setMovendo] = useState(false); // gravando alocação

  // Evita que uma resposta antiga (de outro dia) sobrescreva a mais nova
  const pedido = useRef(0);

  // Dias (grupo|data) em que a montagem automática já foi tentada nesta sessão:
  // evita repetir se der erro.
  const montadas = useRef(new Set());

  // Refs para o carregar() não ser recriado (e disparar de novo) quando toast/usuario mudam de identidade
  const toastRef = useRef(toast);
  const usuarioRef = useRef(usuario);
  useEffect(() => {
    toastRef.current = toast;
    usuarioRef.current = usuario;
  });

  // "silencioso": atualiza sem trocar o quadro por "Carregando..."
  const carregar = useCallback(
    async (silencioso = false) => {
      const meu = ++pedido.current;

      if (semGrupo) {
        setFila(null);
        setErro("");
        setCarregando(false);
        return;
      }

      if (!silencioso) setCarregando(true);
      setErro("");
      try {
        let resposta = await obterFila(data);
        if (meu !== pedido.current) return;

        // A fila nasce sozinha, com o expediente cadastrado de cada profissional (hoje ou futuro).
        // Uma vez por dia nesta sessão. Para mudar o horário, é nas Configurações.
        const chave = `${resposta.idGrupo ?? "-"}|${data}`;
        const deveMontar =
          data >= hojeSP() && diaPermiteFilaAutomatica(data) && !montadas.current.has(chave);

        if (deveMontar) {
          montadas.current.add(chave);
          try {
            const eu = usuarioRef.current;
            const jaTem = new Set(resposta.profissionais.map((p) => p.id));
            const faltando = (await profissionaisParaFila(eu, soProprio)).filter(
              (p) => !jaTem.has(p.id) && podeCriarFila(eu, p.id)
            );
            const criadas = await montarFilaDoDia(data, faltando);
            if (criadas > 0) {
              toastRef.current.sucesso(
                criadas === 1 ? "Fila do dia montada." : `Fila do dia montada para ${criadas} profissionais.`
              );
              resposta = await obterFila(data);
            }
          } catch (e) {
            toastRef.current.erro(e.message || "Não foi possível montar a fila do dia automaticamente.");
          }
          if (meu !== pedido.current) return;
        }

        setFila(resposta);
      } catch (e) {
        if (meu !== pedido.current) return;
        setFila(null);
        setErro(e.message || "Não foi possível carregar a fila do dia.");
      } finally {
        if (meu === pedido.current) setCarregando(false);
      }
    },
    [data, semGrupo, soProprio]
  );

  useEffect(() => {
    carregar();
  }, [carregar]);

  // A busca é só no front: destaca quem combina e esmaece o resto
  const termo = normalizar(busca);
  const buscando = termo.length > 0;
  const combina = (nome) => normalizar(nome).includes(termo);

  const profissionais = fila?.profissionais ?? [];
  const semMedico = soProprio ? [] : fila?.semMedico ?? [];

  const ehHoje = data === hojeSP();
  const agora = ehHoje ? agoraEmMin() : -1;
  const diaPassado = data < hojeSP(); // a API recusa criar fila em dia passado (DATA_PASSADA)
  const dataOntem = somarDiasISO(data, -1);
  const centroAgora = ehHoje ? agora : null; // só "hoje" abre centralizado na hora atual

  // Mover e criar agendamentos: não para Profissional comum e não em dia passado.
  // Abrir/editar/cancelar um agendamento existente vale para todos (em dia passado só status e observações).
  const podeMover = !soProprio && !diaPassado && !movendo;
  const podeNovoAg = !soProprio && !diaPassado;
  const arrastando = podeMover && idArrastando != null;

  // Por que um horário NÃO aceita agendamento (null = permitido)
  const motivoNegado = (hora, minutos) => {
    if (diaPassado) return "Esse dia já passou";
    if (ehHoje && horaParaMin(hora) + minutos <= agora) return "Esse horário já passou";
    return null;
  };

  // ---------- Novo agendamento ----------
  // alvo = null  -> entra em "Sem médico"
  // alvo = { prof, horarios } -> agenda direto no profissional, num dos horários livres do bloco
  async function abrirNovoAgendamento(alvo) {
    setAbrindoNovoAg(true);
    try {
      const [opcoes, pacientes] = await Promise.all([listarOpcoesAgendamento(), listarPacientes()]);
      setNovoAg({
        pacientes,
        procedimentos: opcoes.procedimentos,
        prof: alvo?.prof ?? null,
        horarios: alvo?.horarios ?? null,
      });
    } catch (e) {
      console.error("[FilaDia] opções de agendamento:", e);
      toast.erro(e.message || "Não foi possível carregar pacientes e procedimentos.");
    } finally {
      setAbrindoNovoAg(false);
    }
  }

  // Se der erro, o próprio modal mostra a mensagem da API e continua aberto
  async function confirmarNovoAgendamento(corpo) {
    try {
      // Sem médico não tem horário escolhido: hoje usa a hora atual; outros dias, a abertura da clínica
      const hora = corpo.hora ?? (ehHoje ? minParaHora(agoraEmMin()) : "08:00");
      await criarAgendamento({ data, idProfissional: novoAg.prof?.id, ...corpo, hora });
    } catch (e) {
      console.error("[FilaDia] criar agendamento:", e);
      throw e;
    }
    toast.sucesso(novoAg.prof ? `Agendamento criado às ${corpo.hora}.` : "Agendamento criado em Sem médico.");
    setNovoAg(null);
    await carregar(true);
  }

  // ---------- Editar / cancelar agendamento ----------
  async function abrirEdicao(resumo, { hora = null, idProfissional = null } = {}) {
    if (abrindoEdicao) return;
    setAbrindoEdicao(true);
    try {
      const [opcoes, lista] = await Promise.all([
        listarOpcoesAgendamento(),
        profissionaisParaFila(usuario, soProprio),
      ]);
      setEditando({
        resumo,
        hora,
        idProfissional,
        procedimentos: opcoes.procedimentos,
        status: opcoes.status,
        profissionais: lista,
      });
    } catch (e) {
      console.error("[FilaDia] abrir agendamento:", e);
      toast.erro(e.message || "Não foi possível abrir o agendamento.");
    } finally {
      setAbrindoEdicao(false);
    }
  }

  // Se der erro, o modal mostra a mensagem e continua aberto (ele captura o que lançarmos aqui)
  async function salvarEdicao(id, corpo) {
    await atualizarAgendamento(id, corpo);
    toast.sucesso("Agendamento atualizado.");
    setEditando(null);
    await carregar(true);
  }

  async function cancelarDoDia(atual, idStatusCancelado) {
    await cancelarAgendamento(atual, idStatusCancelado);
    toast.sucesso("Agendamento cancelado.");
    setEditando(null);
    await carregar(true);
  }

  // ---------- Arraste ----------
  function iniciarArraste(e, idAgendamento) {
    e.dataTransfer.setData("text/plain", String(idAgendamento)); // o Firefox exige algum dado
    e.dataTransfer.effectAllowed = "move";
    // Adia a mudança do quadro: alterar o DOM dentro do dragstart pode cancelar o arraste
    setTimeout(() => setIdArrastando(idAgendamento), 0);
  }

  function terminarArraste() {
    setIdArrastando(null);
  }

  async function soltarNoHorario(idProfissional, hora) {
    const id = idArrastando;
    terminarArraste();
    if (id == null) return;

    setMovendo(true);
    try {
      await alocarAgendamento(id, { data, idProfissional, hora });
      toast.sucesso(`Paciente alocado às ${hora}.`);
      await carregar(true);
    } catch (e) {
      console.error("[FilaDia] alocar agendamento:", e);
      toast.erro(e.message || "Não foi possível alocar o paciente.");
    } finally {
      setMovendo(false);
    }
  }

  const acoes = (
    <div className="fd-acoes">
      <div className="fd-nav">
        <button type="button" aria-label="Dia anterior" onClick={() => setData(dataOntem)}>
          <LuChevronLeft />
        </button>
        <strong>{rotuloDia(data)}</strong>
        <button type="button" aria-label="Próximo dia" onClick={() => setData(somarDiasISO(data, 1))}>
          <LuChevronRight />
        </button>
      </div>

      <button type="button" className="fd-hoje" onClick={() => setData(hojeSP())}>
        Hoje
      </button>

      {!soProprio && (
        <label className="fd-busca">
          <LuSearch aria-hidden="true" />
          <input
            type="search"
            placeholder="Buscar paciente"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </label>
      )}
    </div>
  );

  return (
    <Folha titulo="Fila do dia" subtitulo="Atendimentos do dia, organizados por profissional" acoes={acoes}>
      {semGrupo && <p className="fd-aviso">Escolha um grupo para ver a fila.</p>}

      {!semGrupo && carregando && <p className="fd-aviso">Carregando a fila do dia...</p>}

      {!semGrupo && !carregando && erro && (
        <div className="fd-aviso erro">
          <span>{erro}</span>
          <button type="button" onClick={() => carregar()}>
            Tentar novamente
          </button>
        </div>
      )}

      {!semGrupo && !carregando && !erro && fila && (
        <>
          <div className="fd-resumo">
            <span className="fd-total">
              Total de atendimentos: <b>{fila.resumo.total}</b>
            </span>
            {CONTADORES.map((c) => (
              <span key={c.chave} className="fd-contador">
                <i className={c.classe} />
                <b>{fila.resumo[c.chave]}</b> {c.rotulo}
              </span>
            ))}
          </div>

          {profissionais.length === 0 && (
            <div className="fd-aviso">
              <span>
                {diaPassado
                  ? "Não havia fila neste dia."
                  : "Nenhuma fila para este dia. A fila segue o horário de cada profissional, definido nas Configurações."}
              </span>
            </div>
          )}

          {(profissionais.length > 0 || semMedico.length > 0) && (
            <div className="fd-quadro">
              {!soProprio && (
                <Coluna
                  titulo="Sem Fisioterapeuta"
                  variante="semmedico"
                  resumo={`${semMedico.length} aguardando`}
                  quantidade={semMedico.length}
                  acoes={
                    podeNovoAg && (
                      <div className="fd-col-acoes">
                        <button
                          type="button"
                          className="fd-icone-btn"
                          title="Novo agendamento sem médico"
                          aria-label="Novo agendamento sem médico"
                          onClick={() => abrirNovoAgendamento(null)}
                          disabled={abrindoNovoAg}
                        >
                          <LuPlus />
                        </button>
                      </div>
                    )
                  }
                >
                  {semMedico.length === 0 && <p className="fd-vazio">Nenhum paciente</p>}
                  {semMedico.map((s) => {
                    const bate = buscando && combina(s.paciente);
                    return (
                      <CartaoSemMedico
                        key={s.id}
                        s={s}
                        destaque={bate}
                        esmaecido={buscando && !bate}
                        sendoArrastado={idArrastando === s.id}
                        onArrastar={podeMover ? iniciarArraste : undefined}
                        onSoltar={terminarArraste}
                        onAbrir={(ag) => abrirEdicao(ag)}
                      />
                    );
                  })}
                </Coluna>
              )}

              {profissionais.map((p) => {
                const minutos = p.expediente?.minutosPorHorario ?? 0;
                const livres = Math.max((p.total ?? 0) - (p.ocupados ?? 0), 0) * minutos;
                const blocos = agruparHorarios(p.horarios, minutos);
                const exp = p.expediente;
                const expediente = exp?.inicio && exp?.fim ? `Expediente ${horaDe(exp.inicio)} às ${horaDe(exp.fim)}` : null;

                return (
                  <Coluna
                    key={p.id}
                    quantidade={p.horarios.length}
                    centro={centroAgora}
                    titulo={p.nome}
                    subtitulo={p.especialidade}
                    resumo={`${p.ocupados} atend. · ${rotuloDuracao(livres)} livres`}
                    detalhe={expediente}
                  >
                    {p.horarios.length === 0 && <p className="fd-vazio">Sem horários neste dia.</p>}
                    {blocos.map((b) => {
                      if (b.tipo === "livre") {
                        return (
                          <BlocoLivre
                            key={`l${b.horas[0]}`}
                            horas={b.horas}
                            minutos={minutos}
                            esmaecido={buscando}
                            podeAgendar={podeNovoAg}
                            arrastando={arrastando}
                            motivoSlot={(hora) => motivoNegado(hora, minutos)}
                            onSoltarEm={(hora) => soltarNoHorario(p.id, hora)}
                            onNovo={(horarios) => abrirNovoAgendamento({ prof: p, horarios })}
                          />
                        );
                      }

                      const { h } = b;
                      const bate = buscando && combina(h.agendamento.paciente);
                      return (
                        <CartaoAgendamento
                          key={`a${h.agendamento.id}`}
                          hora={h.hora}
                          fim={fimDoHorario(h.hora, minutos)}
                          a={h.agendamento}
                          destaque={bate}
                          esmaecido={buscando && !bate}
                          recebendo={arrastando && idArrastando !== h.agendamento.id}
                          sendoArrastado={idArrastando === h.agendamento.id}
                          onArrastar={podeMover ? iniciarArraste : undefined}
                          onSoltar={terminarArraste}
                          onAbrir={(ag) => abrirEdicao(ag, { hora: h.hora, idProfissional: p.id })}
                        />
                      );
                    })}
                  </Coluna>
                );
              })}
            </div>
          )}
        </>
      )}

      {editando && (
        <EditarAgendamentoModal
          resumo={editando.resumo}
          data={data}
          hora={editando.hora}
          idProfissional={editando.idProfissional}
          procedimentos={editando.procedimentos}
          status={editando.status}
          profissionais={editando.profissionais}
          somenteStatus={diaPassado}
          travarProfissional={soProprio}
          onSalvar={salvarEdicao}
          onCancelarAg={cancelarDoDia}
          onFechar={() => setEditando(null)}
        />
      )}

      {novoAg && (
        <NovoAgendamentoModal
          titulo={novoAg.prof ? `Novo agendamento · ${novoAg.prof.nome}` : "Novo agendamento sem médico"}
          subtitulo={
            novoAg.prof
              ? `${rotuloDia(data)}. Escolha o horário, o paciente e o procedimento.`
              : `${rotuloDia(data)}. O paciente entra em "Sem médico"; depois arraste para um horário livre.`
          }
          pacientes={novoAg.pacientes}
          procedimentos={novoAg.procedimentos}
          horarios={novoAg.horarios}
          onSalvar={confirmarNovoAgendamento}
          onFechar={() => setNovoAg(null)}
        />
      )}
    </Folha>
  );
}

export default FilaDia;