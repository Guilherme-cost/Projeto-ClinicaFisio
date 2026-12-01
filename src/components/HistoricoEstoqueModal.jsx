import { useEffect, useState } from "react";
import { LuX } from "react-icons/lu";
import { movimentacoes } from "../services/estoqueService";

const TIPOS = { entrada: "Entrada", saida: "Saída", inventario: "Inventário" };

// "2026-11-30T14:32:10" -> "30/11/2026 14:32" (sem converter fuso: a API já manda hora local)
function formatarData(texto) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(texto ?? ""));
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : String(texto ?? "");
}

function HistoricoEstoqueModal({ item, onFechar }) {
  const [lista, setLista] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let ativo = true;
    movimentacoes({ idItem: item.id })
      .then((l) => ativo && setLista(l))
      .catch((e) => ativo && setErro(e.message || "Não foi possível carregar o histórico."))
      .finally(() => ativo && setCarregando(false));
    return () => {
      ativo = false;
    };
  }, [item.id]);

  return (
    <div className="modal-fundo">
      <div className="modal est-modal-largo" role="dialog" aria-modal="true">
        <div className="modal-topo">
          <div>
            <h3>Histórico</h3>
            <p>
              {item.nome} · {item.codigo}
            </p>
          </div>
          <button type="button" className="modal-fechar" onClick={onFechar} aria-label="Fechar">
            <LuX />
          </button>
        </div>

        <div className="linha-degrade" />

        <div className="est-corpo">
          {carregando && <p className="est-dica">Carregando o histórico...</p>}
          {erro && (
            <div className="est-erro" role="alert">
              {erro}
            </div>
          )}
          {!carregando && !erro && lista.length === 0 && <p className="est-dica">Nenhuma movimentação neste item.</p>}

          {!carregando && !erro && lista.length > 0 && (
            <div className="est-tabela-wrap">
              <table className="est-tabela">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Tipo</th>
                    <th>Variação</th>
                    <th>Saldo</th>
                    <th>Motivo</th>
                    <th>Usuário</th>
                  </tr>
                </thead>
                <tbody>
                  {lista.map((m) => (
                    <tr key={m.id}>
                      <td>{formatarData(m.data)}</td>
                      <td>{TIPOS[m.tipo] ?? m.tipo}</td>
                      <td className={m.variacao > 0 ? "est-pos" : m.variacao < 0 ? "est-neg" : ""}>
                        <b>{m.variacao > 0 ? `+${m.variacao}` : m.variacao}</b>
                      </td>
                      <td>
                        {m.saldoAnterior} → {m.saldoNovo}
                      </td>
                      <td>{m.motivo || "—"}</td>
                      <td>{m.usuario}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="modal-rodape">
          <button type="button" className="btn-secundario" onClick={onFechar}>
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}

export default HistoricoEstoqueModal;