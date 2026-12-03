import { useCallback, useEffect, useRef, useState } from "react";
import "./FilaDia.acessibilidade.css";
import { LuChevronLeft, LuChevronRight, LuPencil, LuPlus, LuSearch, LuTrash2 } from "react-icons/lu";
import Folha from "../components/Folha";
import CriarFilaModal from "../components/CriarFilaModal";
import EditarFilaModal from "../components/EditarFilaModal";
import ExcluirFilaModal from "../components/ExcluirFilaModal";
import { useToast } from "../components/toastContext";
import { useAuth } from "../contexts/AuthContext";
import { ehProfissional, podeCriarFila, PESO_MINIMO, temPeso } from "../config/permissoes";
import { ehMaster, useEscopo } from "../services/escopo";
import {
  alterarFila,
  copiarFila,
  criarFila,
  excluirFila,
  listarProfissionais,
  obterFila,
} from "../services/filaDiaService";
import { horaParaMin, hojeSP, minParaHora, rotuloDia, rotuloDuracao, somarDiasISO } from "../utils/relogioSP";
import "./Pacientes.css"; // reaproveita o visual dos modais
import "./FilaDia.css";

const STATUS = {
  Agendado: { rotulo: "Agendado", classe: "agendado" },
  Confirmado: { rotulo: "Confirmado", classe: "confirmado" },
  Aguardando: { rotulo: "Aguardando", classe: "aguardando" },
  EmAtendimento: { rotulo: "Em atendimento", classe: "atendimento" },
  Concluido: { rotulo: "Concluído", classe: "concluido" },
};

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

// Só para exibir o "até HH:mm" do cartão (a grade em si vem pronta da API)
const fimDoHorario = (hora, minutos) => minParaHora(horaParaMin(hora) + minutos);

function Etiqueta({ classe, children }) {
  return (
    <span className={`fd-badge ${classe}`}>
      <i />
      {children}
    </span>
  );
}

function CartaoAgendamento({ hora, fim, a, destaque, esmaecido }) {
  // Status desconhecido: mostra o texto como veio
  const st = STATUS[a.status] ?? { rotulo: String(a.status ?? "—"), classe: "agendado" };
  return (
    <article
      className={`fd-cartao ${st.classe} ${a.atrasado ? "atrasado" : ""} ${destaque ? "destaque" : ""} ${
        esmaecido ? "esmaecido" : ""
      }`}
    >
      <div className="fd-hora">
        <b>{hora}</b>
        <small>até {fim}</small>
      </div>
      <div className="fd-info">
        <strong>{a.paciente}</strong>
        <span>{a.procedimento}</span>
        {a.chegadaEm && <span>chegou {horaDe(a.chegadaEm)}</span>}
      </div>
      <div className="fd-etiquetas">
        <Etiqueta classe={st.classe}>{st.rotulo}</Etiqueta>
        {a.encaixe && <Etiqueta classe="encaixe">Encaixe</Etiqueta>}
        {a.atrasado && <Etiqueta classe="atrasado">Atrasado</Etiqueta>}
      </div>
    </article>
  );
}

function HorarioLivre({ hora, fim, minutos, podeAgendar, esmaecido }) {
  return (
    <div className={`fd-livre ${esmaecido ? "esmaecido" : ""}`}>
      <div className="fd-hora">
        <b>{hora}</b>
        <small>até {fim}</small>
      </div>
      <span className="fd-livre-texto">Livre · {rotuloDuracao(minutos)}</span>
      {podeAgendar && (
        <span className="fd-em-breve" title="Em breve">
          <button type="button" className="fd-mais" disabled aria-label={`Agendar às ${hora} (em breve)`}>
            <LuPlus />
          </button>
        </span>
      )}
    </div>
  );
}

// Por enquanto a API manda "semMedico" sempre vazio. O formato abaixo segue o mock antigo
// (id, paciente, motivo, chegadaEm) e será conferido quando o encaixe existir na API.
function CartaoSemMedico({ s, destaque, esmaecido }) {
  const motivo = s.motivo ?? s.procedimento;
  return (
    <article className={`fd-cartao semhorario ${destaque ? "destaque" : ""} ${esmaecido ? "esmaecido" : ""}`}>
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

function Coluna({ titulo, subtitulo, resumo, acoes, children }) {
  return (
    <section className="fd-coluna">
      <header>
        <h2>
          {titulo}
          {subtitulo && <small className="fd-espec">{subtitulo}</small>}
        </h2>
        {resumo && <span>{resumo}</span>}
        {acoes}
      </header>
      <div className="fd-itens">{children}</div>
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

  const [modalCriar, setModalCriar] = useState(null); // { profissionais }
  const [editar, setEditar] = useState(null); // { prof }
  const [excluir, setExcluir] = useState(null); // { prof }
  const [abrindoCriar, setAbrindoCriar] = useState(false);

  // Evita que uma resposta antiga (de outro dia) sobrescreva a mais nova
  const pedido = useRef(0);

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
        const resposta = await obterFila(data);
        if (meu !== pedido.current) return;
        setFila(resposta);
      } catch (e) {
        if (meu !== pedido.current) return;
        setFila(null);
        setErro(e.message || "Não foi possível carregar a fila do dia.");
      } finally {
        if (meu === pedido.current) setCarregando(false);
      }
    },
    [data, semGrupo]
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

  const diaPassado = data < hojeSP(); // a API recusa criar fila em dia passado (DATA_PASSADA)
  const podeCriar = podeCriarFila(usuario, usuario?.idProfissional); // qualquer perfil que possa criar a fila de alguém
  const podeCopiar = temPeso(usuario, PESO_MINIMO.criarFilaTodos);
  const dataOntem = somarDiasISO(data, -1);

  async function abrirCriar() {
    if (soProprio && !usuario?.idProfissional) {
      toast.erro("Seu usuário não está vinculado a um profissional. Fale com o administrador.");
      return;
    }

    setAbrindoCriar(true);
    try {
      let lista = [];
      try {
        lista = await listarProfissionais();
      } catch (e) {
        if (!soProprio) throw e; // o Profissional pode não ter acesso a essa rota: usa o próprio cadastro
      }

      if (soProprio) {
        lista = lista.filter((p) => p.id === usuario.idProfissional);
        if (lista.length === 0) {
          lista = [{ id: usuario.idProfissional, nome: usuario.nome, especialidade: "" }];
        }
      }

      if (lista.length === 0) {
        toast.erro("Nenhum profissional ativo neste grupo.");
        return;
      }
      setModalCriar({ profissionais: lista });
    } catch (e) {
      toast.erro(e.message || "Não foi possível carregar os profissionais.");
    } finally {
      setAbrindoCriar(false);
    }
  }

  async function confirmarCriar(corpo) {
    const criados = await criarFila(corpo);
    const n = Array.isArray(criados) ? criados.length : corpo.profissionais.length;
    toast.sucesso(n === 1 ? "Fila criada." : `Fila criada para ${n} profissionais.`);
    setModalCriar(null);
    await carregar(true);
  }

  async function copiarDeOntem() {
    const r = await copiarFila(dataOntem, data);
    const ignorados = r?.ignorados
      ? ` ${r.ignorados} ignorado(s): já tinham fila neste dia ou foram inativados.`
      : "";
    toast.sucesso(`${r?.copiados ?? 0} fila(s) copiada(s).${ignorados}`);
    setModalCriar(null);
    await carregar(true);
  }

  async function confirmarEditar(dados) {
    await alterarFila(editar.prof.expediente.id, dados);
    toast.sucesso("Horário atualizado.");
    setEditar(null);
    await carregar(true);
  }

  async function confirmarExcluir() {
    await excluirFila(excluir.prof.expediente.id);
    toast.sucesso("Fila excluída.");
    setExcluir(null);
    await carregar(true);
  }

  const acoes = (
    <div className="fd-acoes">
      <div className="fd-nav">
        <button type="button" aria-label="Dia anterior" onClick={() => setData(somarDiasISO(data, -1))}>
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
        <>
          <label className="fd-busca">
            <LuSearch aria-hidden="true" />
            <input
              type="search"
              placeholder="Buscar paciente"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          </label>

          <span className="fd-em-breve" title="Em breve">
            <button type="button" className="fd-novo" disabled aria-label="Novo encaixe (em breve)">
              <LuPlus />
            </button>
          </span>
        </>
      )}

      {!semGrupo && !diaPassado && !soProprio && podeCriar && profissionais.length > 0 && (
        <button type="button" className="fd-criar" onClick={abrirCriar} disabled={abrindoCriar}>
          <LuPlus /> Adicionar fila
        </button>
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
              <span>Nenhuma fila criada para este dia.</span>
              {!diaPassado && podeCriar && (
                <button type="button" onClick={abrirCriar} disabled={abrindoCriar}>
                  Criar fila
                </button>
              )}
            </div>
          )}

          {(profissionais.length > 0 || semMedico.length > 0) && (
            <div className="fd-quadro">
              {!soProprio && (
                <Coluna titulo="Sem médico" resumo={`(${semMedico.length})`}>
                  {semMedico.length === 0 && <p className="fd-vazio">Nenhum paciente</p>}
                  {semMedico.map((s) => {
                    const bate = buscando && combina(s.paciente);
                    return <CartaoSemMedico key={s.id} s={s} destaque={bate} esmaecido={buscando && !bate} />;
                  })}
                </Coluna>
              )}

              {profissionais.map((p) => {
                const minutos = p.expediente?.minutosPorHorario ?? 0;
                const livres = Math.max((p.total ?? 0) - (p.ocupados ?? 0), 0) * minutos;
                const gerencia = podeCriarFila(usuario, p.id);

                return (
                  <Coluna
                    key={p.id}
                    titulo={p.nome}
                    subtitulo={p.especialidade}
                    resumo={`${p.ocupados} atend. · ${rotuloDuracao(livres)} livres`}
                    acoes={
                      gerencia && (
                        <div className="fd-col-acoes">
                          <button
                            type="button"
                            className="fd-icone-btn"
                            title="Editar horário"
                            aria-label={`Editar horário de ${p.nome}`}
                            onClick={() => setEditar({ prof: p })}
                          >
                            <LuPencil />
                          </button>
                          <button
                            type="button"
                            className="fd-icone-btn perigo"
                            title="Excluir fila"
                            aria-label={`Excluir fila de ${p.nome}`}
                            onClick={() => setExcluir({ prof: p })}
                          >
                            <LuTrash2 />
                          </button>
                        </div>
                      )
                    }
                  >
                    {p.horarios.length === 0 && <p className="fd-vazio">Sem horários neste dia.</p>}
                    {p.horarios.map((h) => {
                      const fim = fimDoHorario(h.hora, minutos);

                      if (h.livre || !h.agendamento) {
                        return (
                          <HorarioLivre
                            key={`l${h.hora}`}
                            hora={h.hora}
                            fim={fim}
                            minutos={minutos}
                            podeAgendar={!soProprio}
                            esmaecido={buscando}
                          />
                        );
                      }

                      const bate = buscando && combina(h.agendamento.paciente);
                      return (
                        <CartaoAgendamento
                          key={`a${h.agendamento.id}`}
                          hora={h.hora}
                          fim={fim}
                          a={h.agendamento}
                          destaque={bate}
                          esmaecido={buscando && !bate}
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

      {modalCriar && (
        <CriarFilaModal
          rotuloData={rotuloDia(data)}
          data={data}
          profissionais={modalCriar.profissionais}
          idsComFila={new Set(profissionais.map((p) => p.id))}
          podeCopiar={podeCopiar}
          rotuloCopiar={`Copia a fila de ${rotuloDia(dataOntem)} para este dia.`}
          onSalvar={confirmarCriar}
          onCopiar={copiarDeOntem}
          onFechar={() => setModalCriar(null)}
        />
      )}

      {editar && (
        <EditarFilaModal
          nome={editar.prof.nome}
          rotuloData={rotuloDia(data)}
          expediente={editar.prof.expediente}
          onSalvar={confirmarEditar}
          onFechar={() => setEditar(null)}
        />
      )}

      {excluir && (
        <ExcluirFilaModal
          nome={excluir.prof.nome}
          rotuloData={rotuloDia(data)}
          onConfirmar={confirmarExcluir}
          onFechar={() => setExcluir(null)}
        />
      )}
    </Folha>
  );
}

export default FilaDia;