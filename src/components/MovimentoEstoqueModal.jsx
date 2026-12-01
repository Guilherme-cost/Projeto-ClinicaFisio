import { useMemo, useState } from "react";
import { LuX } from "react-icons/lu";

const normalizar = (t) =>
  String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

// item fornecido = entrada/saída de um item da tabela. item null = "Nova entrada" (escolhe o item aqui).
function MovimentoEstoqueModal({ tipo, item, lista, podeCadastrar, onCadastrarNovo, onSalvar, onFechar }) {
  const entrada = tipo === "entrada";
  const escolherItem = !item;

  const [idItem, setIdItem] = useState(item?.id ?? "");
  const [filtro, setFiltro] = useState("");
  const [quantidade, setQuantidade] = useState("");
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const escolhido = item ?? lista.find((i) => String(i.id) === String(idItem));

  const opcoes = useMemo(() => {
    const t = normalizar(filtro);
    const filtradas = lista.filter((i) => !t || normalizar(i.nome).includes(t) || normalizar(i.codigo).includes(t));
    // Mantém o item já escolhido visível mesmo que a busca não o inclua mais
    if (escolhido && !filtradas.some((i) => i.id === escolhido.id)) filtradas.unshift(escolhido);
    return filtradas;
  }, [lista, filtro, escolhido]);

  async function enviar(evento) {
    evento.preventDefault();

    if (!idItem) {
      setErro("Escolha o item.");
      return;
    }
    const q = Number(quantidade);
    if (quantidade === "" || !Number.isInteger(q) || q < 1) {
      setErro("Informe uma quantidade inteira, maior ou igual a 1.");
      return;
    }

    const corpo = { quantidade: q };
    if (motivo.trim()) corpo.motivo = motivo.trim();

    setOcupado(true);
    setErro("");
    try {
      await onSalvar(Number(idItem), corpo); // se der certo, a tela fecha este modal
    } catch (e) {
      // Ex.: 409 ESTOQUE_INSUFICIENTE: o "title" já diz o saldo atual. O modal continua aberto.
      setErro(e.message || "Não foi possível registrar a movimentação.");
      setOcupado(false);
    }
  }

  return (
    <div className="modal-fundo">
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal-topo">
          <div>
            <h3>{escolherItem ? "Nova entrada" : entrada ? "Registrar entrada" : "Registrar saída"}</h3>
            {item && (
              <p>
                {item.nome} · saldo atual: {item.quantidade}
              </p>
            )}
          </div>
          <button type="button" className="modal-fechar" onClick={onFechar} aria-label="Fechar">
            <LuX />
          </button>
        </div>

        <div className="linha-degrade" />

        <form onSubmit={enviar} noValidate>
          <div className="est-corpo">
            {escolherItem && (
              <>
                <div className="campo">
                  <label htmlFor="mv-busca">Buscar item</label>
                  <input
                    id="mv-busca"
                    type="search"
                    placeholder="Nome ou código"
                    value={filtro}
                    onChange={(e) => setFiltro(e.target.value)}
                  />
                </div>
                <div className="campo">
                  <label htmlFor="mv-item">Item</label>
                  <select
                    id="mv-item"
                    value={idItem}
                    onChange={(e) => {
                      setIdItem(e.target.value);
                      setErro("");
                    }}
                  >
                    <option value="">Selecione...</option>
                    {opcoes.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.nome} ({i.codigo}) · saldo {i.quantidade}
                      </option>
                    ))}
                  </select>
                  {podeCadastrar && (
                    <button type="button" className="est-link" onClick={onCadastrarNovo}>
                      Cadastrar novo item
                    </button>
                  )}
                </div>
              </>
            )}

            <div className="campo">
              <label htmlFor="mv-qtd">Quantidade</label>
              <input
                id="mv-qtd"
                type="number"
                min="1"
                step="1"
                value={quantidade}
                onChange={(e) => {
                  setQuantidade(e.target.value);
                  setErro("");
                }}
              />
            </div>

            <div className="campo">
              <label htmlFor="mv-motivo">Motivo (opcional)</label>
              <input
                id="mv-motivo"
                type="text"
                placeholder={entrada ? "Ex.: Compra" : "Ex.: Uso em atendimento"}
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
              />
            </div>

            {escolhido && escolherItem && idItem && (
              <p className="est-dica">
                Saldo atual de {escolhido.nome}: <b>{escolhido.quantidade}</b>
              </p>
            )}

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
              {entrada ? "Registrar entrada" : "Registrar saída"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default MovimentoEstoqueModal;