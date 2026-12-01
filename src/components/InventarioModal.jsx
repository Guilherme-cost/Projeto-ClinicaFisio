import { useMemo, useState } from "react";
import { LuX } from "react-icons/lu";

const normalizar = (t) =>
  String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

function InventarioModal({ itens, onSalvar, onFechar }) {
  const [contados, setContados] = useState({}); // { [idItem]: "texto digitado" }
  const [observacao, setObservacao] = useState("");
  const [filtro, setFiltro] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [resultado, setResultado] = useState(null);

  const visiveis = useMemo(() => {
    const t = normalizar(filtro);
    return itens.filter((i) => !t || normalizar(i.nome).includes(t) || normalizar(i.codigo).includes(t));
  }, [itens, filtro]);

  const preenchidos = itens.filter((i) => String(contados[i.id] ?? "").trim() !== "").length;

  function alterar(id, valor) {
    setContados((c) => ({ ...c, [id]: valor }));
    setErro("");
  }

  async function enviar(evento) {
    evento.preventDefault();

    // Envia só as linhas preenchidas
    const linhas = [];
    for (const i of itens) {
      const bruto = String(contados[i.id] ?? "").trim();
      if (bruto === "") continue;
      const n = Number(bruto);
      if (!Number.isInteger(n) || n < 0) {
        setErro(`${i.nome}: informe um número inteiro, maior ou igual a 0.`);
        return;
      }
      linhas.push({ idItem: i.id, quantidadeContada: n });
    }
    if (linhas.length === 0) {
      setErro("Preencha a quantidade contada de ao menos um item.");
      return;
    }

    const corpo = { itens: linhas };
    if (observacao.trim()) corpo.observacao = observacao.trim();

    setOcupado(true);
    setErro("");
    try {
      setResultado(await onSalvar(corpo));
    } catch (e) {
      setErro(e.message || "Não foi possível registrar o inventário.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="modal-fundo">
      <div className="modal est-modal-largo" role="dialog" aria-modal="true">
        <div className="modal-topo">
          <div>
            <h3>Inventário</h3>
            <p>Informe a quantidade contada. Linhas em branco são ignoradas.</p>
          </div>
          <button type="button" className="modal-fechar" onClick={onFechar} aria-label="Fechar">
            <LuX />
          </button>
        </div>

        <div className="linha-degrade" />

        {resultado ? (
          <>
            <div className="est-corpo">
              <p>
                <b>{resultado.ajustados}</b> ajustado(s), <b>{resultado.semDiferenca}</b> sem diferença.
              </p>
              {(resultado.ajustes ?? []).length > 0 && (
                <ul className="est-ajustes">
                  {resultado.ajustes.map((a) => (
                    <li key={a.id}>
                      {a.item}: {a.saldoAnterior} → {a.saldoNovo}{" "}
                      <span className={a.variacao > 0 ? "positivo" : "negativo"}>
                        ({a.variacao > 0 ? `+${a.variacao}` : a.variacao})
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="modal-rodape">
              <button type="button" className="btn-primario" onClick={onFechar}>
                Fechar
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={enviar} noValidate>
            <div className="est-corpo">
              <div className="campo">
                <label htmlFor="inv-busca">Buscar item</label>
                <input
                  id="inv-busca"
                  type="search"
                  placeholder="Nome ou código"
                  value={filtro}
                  onChange={(e) => setFiltro(e.target.value)}
                />
              </div>

              <div className="est-inv-lista">
                <div className="est-inv-linha cabeca">
                  <span>Item</span>
                  <span>Sistema</span>
                  <span>Contado</span>
                </div>
                {visiveis.map((i) => (
                  <div className="est-inv-linha" key={i.id}>
                    <span>
                      <strong>{i.nome}</strong>
                      <small>{i.codigo}</small>
                    </span>
                    <span>{i.quantidade}</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      aria-label={`Quantidade contada de ${i.nome}`}
                      value={contados[i.id] ?? ""}
                      onChange={(e) => alterar(i.id, e.target.value)}
                    />
                  </div>
                ))}
                {visiveis.length === 0 && <p className="est-dica">Nenhum item encontrado.</p>}
              </div>

              <div className="campo">
                <label htmlFor="inv-obs">Observação (opcional)</label>
                <input
                  id="inv-obs"
                  type="text"
                  placeholder="Ex.: Contagem de dezembro"
                  value={observacao}
                  onChange={(e) => setObservacao(e.target.value)}
                />
              </div>

              <p className="est-dica">{preenchidos} item(ns) preenchido(s)</p>

              {erro && (
                <div className="est-erro" role="alert">
                  {erro}
                </div>
              )}
            </div>

            <div className="modal-rodape">
              <button type="button" className="btn-secundario" onClick={onFechar}>
                Cancelar
              </button>
              <button type="submit" className="btn-primario" disabled={ocupado}>
                Registrar inventário
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default InventarioModal;