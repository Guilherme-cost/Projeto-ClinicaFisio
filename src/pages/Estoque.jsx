import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LuClipboardCheck, LuPencil, LuPlus, LuPowerOff, LuRotateCcw, LuSearch } from "react-icons/lu";
import Folha from "../components/Folha";
import MovimentoEstoqueModal from "../components/MovimentoEstoqueModal";
import ItemEstoqueModal from "../components/ItemEstoqueModal";
import InventarioModal from "../components/InventarioModal";
import HistoricoEstoqueModal from "../components/HistoricoEstoqueModal";
import ConfirmarModal from "../components/ConfirmarModal";
import { useToast } from "../components/toastContext";
import { useAuth } from "../contexts/AuthContext";
import { podeGerenciarEstoque, podeMovimentarEstoque } from "../config/permissoes";
import { ehMaster, useEscopo } from "../services/escopo";
import {
  atualizarItem,
  criarItem,
  inativarItem,
  listarCategorias,
  listarItens,
  obterResumo,
  reativarItem,
  registrarEntrada,
  registrarInventario,
  registrarSaida,
} from "../services/estoqueService";
import "./Pacientes.css"; // reaproveita o visual dos modais
import "./Estoque.css";

const CARDS = [
  { chave: "itensCadastrados", rotulo: "Itens cadastrados", classe: "" },
  { chave: "estoqueBaixo", rotulo: "Estoque baixo", classe: "baixo" },
  { chave: "criticos", rotulo: "Críticos", classe: "critico" },
  { chave: "movimentacoesNoMes", rotulo: "Movimentações no mês", classe: "" },
];

const limitar = (n) => Math.min(Math.max(Number(n) || 0, 0), 100);

function Estoque() {
  const toast = useToast();
  const { usuario } = useAuth();
  const podeMov = podeMovimentarEstoque(usuario);
  const podeGer = podeGerenciarEstoque(usuario);

  const escopo = useEscopo();
  const semGrupo = ehMaster() && !escopo.idGrupo; // Master sem grupo escolhido: não chama a API

  const [resumo, setResumo] = useState(null);
  const [categorias, setCategorias] = useState([]);
  const [itens, setItens] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");

  const [busca, setBusca] = useState("");
  const [buscaAplicada, setBuscaAplicada] = useState("");
  const [filtro, setFiltro] = useState(""); // "" = Todos | "baixo" | "critico" | "cat:<nome>"
  const [inativos, setInativos] = useState(false);

  const [movimento, setMovimento] = useState(null); // { tipo, item, lista }
  const [itemModal, setItemModal] = useState(null); // { item } (item null = novo)
  const [inventario, setInventario] = useState(null); // { itens }
  const [historico, setHistorico] = useState(null); // { item }
  const [confirmar, setConfirmar] = useState(null); // { item, acao: "inativar" | "reativar" }
  const [abrindo, setAbrindo] = useState(false);

  // Espera 300 ms depois da última tecla antes de buscar na API
  useEffect(() => {
    const t = setTimeout(() => setBuscaAplicada(busca), 300);
    return () => clearTimeout(t);
  }, [busca]);

  const filtros = useMemo(
    () => ({
      busca: buscaAplicada.trim(),
      situacao: filtro === "baixo" || filtro === "critico" ? filtro : "",
      categoria: filtro.startsWith("cat:") ? filtro.slice(4) : "",
      inativo: inativos ? 1 : 0,
    }),
    [buscaAplicada, filtro, inativos]
  );

  // Evita que uma resposta antiga sobrescreva a mais nova
  const pedido = useRef(0);

  // "silencioso": atualiza sem trocar a tabela por "Carregando..."
  const carregarItens = useCallback(
    async (silencioso = false) => {
      const meu = ++pedido.current;

      if (semGrupo) {
        setItens([]);
        setErro("");
        setCarregando(false);
        return;
      }

      if (!silencioso) setCarregando(true);
      setErro("");
      try {
        const lista = await listarItens(filtros);
        if (meu !== pedido.current) return;
        setItens(lista);
      } catch (e) {
        if (meu !== pedido.current) return;
        setItens([]);
        setErro(e.message || "Não foi possível carregar o estoque.");
      } finally {
        if (meu === pedido.current) setCarregando(false);
      }
    },
    [filtros, semGrupo]
  );

  // Cards do topo e chips de categoria. Se falhar, o erro principal aparece na lista.
  const carregarApoio = useCallback(async () => {
    if (semGrupo) {
      setResumo(null);
      setCategorias([]);
      return;
    }
    try {
      const [r, c] = await Promise.all([obterResumo(), listarCategorias()]);
      setResumo(r);
      setCategorias(c);
    } catch {
      /* os cards ficam com "—" */
    }
  }, [semGrupo]);

  useEffect(() => {
    carregarItens();
  }, [carregarItens]);

  useEffect(() => {
    carregarApoio();
  }, [carregarApoio]);

  async function recarregarTudo() {
    await Promise.all([carregarItens(true), carregarApoio()]);
  }

  // ---------- abrir modais que precisam de dados ----------
  async function abrirNovaEntrada() {
    setAbrindo(true);
    try {
      const lista = await listarItens({ inativo: 0 });
      setMovimento({ tipo: "entrada", item: null, lista });
    } catch (e) {
      toast.erro(e.message || "Não foi possível carregar os itens.");
    } finally {
      setAbrindo(false);
    }
  }

  async function abrirInventario() {
    setAbrindo(true);
    try {
      const lista = await listarItens({ inativo: 0 });
      if (lista.length === 0) {
        toast.erro("Não há itens ativos para o inventário.");
        return;
      }
      setInventario({ itens: lista });
    } catch (e) {
      toast.erro(e.message || "Não foi possível carregar os itens.");
    } finally {
      setAbrindo(false);
    }
  }

  // ---------- ações ----------
  async function confirmarMovimento(idItem, dados) {
    const r =
      movimento.tipo === "entrada" ? await registrarEntrada(idItem, dados) : await registrarSaida(idItem, dados);

    // Atualiza só a linha com o item devolvido pela API e recarrega os cards
    if (r?.item) setItens((lista) => lista.map((i) => (i.id === r.item.id ? r.item : i)));
    carregarApoio();

    const nome = r?.item?.nome ?? "item";
    const saldo = r?.item ? ` Saldo atual: ${r.item.quantidade}.` : "";
    toast.sucesso(`${movimento.tipo === "entrada" ? "Entrada" : "Saída"} registrada em ${nome}.${saldo}`);
    setMovimento(null);
  }

  async function salvarItem(dados) {
    if (itemModal.item) {
      await atualizarItem(itemModal.item.id, dados);
      toast.sucesso("Item atualizado.");
    } else {
      await criarItem(dados);
      toast.sucesso("Item cadastrado.");
    }
    setItemModal(null);
    await recarregarTudo();
  }

  async function executarConfirmacao() {
    const { item, acao } = confirmar;
    if (acao === "inativar") await inativarItem(item.id);
    else await reativarItem(item.id);
    toast.sucesso(acao === "inativar" ? "Item inativado." : "Item reativado.");
    setConfirmar(null);
    await recarregarTudo();
  }

  async function enviarInventario(corpo) {
    const r = await registrarInventario(corpo);
    await recarregarTudo();
    return r; // o modal mostra o resultado
  }

  const acoes = (
    <div className="est-acoes">
      {podeGer && (
        <button type="button" className="est-btn contorno" onClick={abrirInventario} disabled={abrindo || semGrupo}>
          <LuClipboardCheck /> Inventário
        </button>
      )}
      {podeMov && (
        <button type="button" className="est-btn azul" onClick={abrirNovaEntrada} disabled={abrindo || semGrupo}>
          <LuPlus /> Nova entrada
        </button>
      )}
    </div>
  );

  return (
    <Folha titulo="Estoque" subtitulo="Controle de materiais e insumos da clínica" acoes={acoes}>
      {semGrupo && <p className="est-aviso">Escolha um grupo para ver o estoque.</p>}

      {!semGrupo && (
        <>
          <div className="est-cards">
            {CARDS.map((c) => (
              <div key={c.chave} className={`est-card ${c.classe}`}>
                <span>{c.rotulo}</span>
                <b>{resumo?.[c.chave] ?? "—"}</b>
              </div>
            ))}
          </div>

          <div className="est-filtros">
            <label className="est-busca">
              <LuSearch aria-hidden="true" />
              <input
                type="search"
                placeholder="Buscar por item ou código"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </label>

            <div className="est-chips">
              <button type="button" className={`est-chip ${filtro === "" ? "ativo" : ""}`} onClick={() => setFiltro("")}>
                Todos
              </button>
              <button
                type="button"
                className={`est-chip ${filtro === "baixo" ? "ativo" : ""}`}
                onClick={() => setFiltro("baixo")}
              >
                Estoque baixo
              </button>
              <button
                type="button"
                className={`est-chip ${filtro === "critico" ? "ativo" : ""}`}
                onClick={() => setFiltro("critico")}
              >
                Críticos
              </button>
              {categorias.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`est-chip ${filtro === `cat:${c}` ? "ativo" : ""}`}
                  onClick={() => setFiltro(`cat:${c}`)}
                >
                  {c}
                </button>
              ))}
            </div>

            {podeGer && (
              <label className="est-check">
                <input type="checkbox" checked={inativos} onChange={(e) => setInativos(e.target.checked)} />
                Mostrar inativos
              </label>
            )}
          </div>

          {carregando && <p className="est-aviso">Carregando o estoque...</p>}

          {!carregando && erro && (
            <div className="est-aviso erro">
              <span>{erro}</span>
              <button type="button" onClick={() => carregarItens()}>
                Tentar novamente
              </button>
            </div>
          )}

          {!carregando && !erro && itens.length === 0 && (
            <p className="est-aviso">
              Nenhum item encontrado.
              {podeGer && !inativos && filtros.busca === "" && filtro === "" && (
                <button type="button" onClick={() => setItemModal({ item: null })}>
                  Cadastrar item
                </button>
              )}
            </p>
          )}

          {!carregando && !erro && itens.length > 0 && (
            <div className="est-tabela-wrap">
              <table className="est-tabela">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Categoria</th>
                    <th>Quantidade</th>
                    <th>Situação</th>
                    <th aria-label="Ações" />
                  </tr>
                </thead>
                <tbody>
                  {itens.map((i) => {
                    const ativo = i.ativo ?? i.inativo === 0;
                    return (
                      <tr key={i.id} className={ativo ? "" : "inativo"}>
                        <td>
                          <button type="button" className="est-nome" onClick={() => setHistorico({ item: i })} title="Ver histórico">
                            {i.nome}
                          </button>
                          <small>{i.codigo}</small>
                        </td>
                        <td>{i.categoria}</td>
                        <td>
                          <div className="est-qtd">
                            <b>{i.quantidade}</b>
                            <small>mín. {i.minimo}</small>
                          </div>
                          <div
                            className="est-barra"
                            role="progressbar"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={limitar(i.percentual)}
                          >
                            <i className={i.situacaoCodigo} style={{ width: `${limitar(i.percentual)}%` }} />
                          </div>
                        </td>
                        <td>
                          {ativo ? (
                            <span className={`est-badge ${i.situacaoCodigo}`}>
                              <i />
                              {i.situacao}
                            </span>
                          ) : (
                            <span className="est-badge inativo">
                              <i />
                              Inativo
                            </span>
                          )}
                        </td>
                        <td>
                          <div className="est-linha-acoes">
                            {ativo && podeMov && (
                              <>
                                <button
                                  type="button"
                                  className="est-btn verde pequeno"
                                  onClick={() => setMovimento({ tipo: "entrada", item: i, lista: [] })}
                                >
                                  Entrada
                                </button>
                                <button
                                  type="button"
                                  className="est-btn amarelo pequeno"
                                  onClick={() => setMovimento({ tipo: "saida", item: i, lista: [] })}
                                >
                                  Saída
                                </button>
                              </>
                            )}
                            {podeGer && ativo && (
                              <button
                                type="button"
                                className="est-icone"
                                title="Editar item"
                                aria-label={`Editar ${i.nome}`}
                                onClick={() => setItemModal({ item: i })}
                              >
                                <LuPencil />
                              </button>
                            )}
                            {podeGer && ativo && (
                              <button
                                type="button"
                                className="est-icone perigo"
                                title="Inativar item"
                                aria-label={`Inativar ${i.nome}`}
                                onClick={() => setConfirmar({ item: i, acao: "inativar" })}
                              >
                                <LuPowerOff />
                              </button>
                            )}
                            {podeGer && !ativo && (
                              <button
                                type="button"
                                className="est-btn contorno pequeno"
                                onClick={() => setConfirmar({ item: i, acao: "reativar" })}
                              >
                                <LuRotateCcw /> Reativar
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {movimento && (
        <MovimentoEstoqueModal
          tipo={movimento.tipo}
          item={movimento.item}
          lista={movimento.lista}
          podeCadastrar={podeGer}
          onCadastrarNovo={() => {
            setMovimento(null);
            setItemModal({ item: null });
          }}
          onSalvar={confirmarMovimento}
          onFechar={() => setMovimento(null)}
        />
      )}

      {itemModal && (
        <ItemEstoqueModal
          item={itemModal.item}
          categorias={categorias}
          onSalvar={salvarItem}
          onFechar={() => setItemModal(null)}
        />
      )}

      {inventario && (
        <InventarioModal itens={inventario.itens} onSalvar={enviarInventario} onFechar={() => setInventario(null)} />
      )}

      {historico && <HistoricoEstoqueModal item={historico.item} onFechar={() => setHistorico(null)} />}

      {confirmar && (
        <ConfirmarModal
          titulo={confirmar.acao === "inativar" ? "Inativar item" : "Reativar item"}
          mensagem={
            confirmar.acao === "inativar"
              ? `Inativar "${confirmar.item.nome}"? O item não será apagado: ele só deixa de aparecer na lista e não recebe movimentações.`
              : `Reativar "${confirmar.item.nome}"?`
          }
          rotuloConfirmar={confirmar.acao === "inativar" ? "Inativar" : "Reativar"}
          perigo={confirmar.acao === "inativar"}
          onConfirmar={executarConfirmacao}
          onFechar={() => setConfirmar(null)}
        />
      )}
    </Folha>
  );
}

export default Estoque;