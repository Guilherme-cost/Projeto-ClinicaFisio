import { useState } from "react";
import { LuX } from "react-icons/lu";

const inteiroNaoNegativo = (v) => v !== "" && Number.isInteger(Number(v)) && Number(v) >= 0;

// item null = cadastrar (pede quantidade inicial). item existente = editar (a quantidade não se edita aqui).
function ItemEstoqueModal({ item, categorias, onSalvar, onFechar }) {
  const editando = !!item;

  const [form, setForm] = useState({
    nome: item?.nome ?? "",
    codigo: item?.codigo ?? "",
    categoria: item?.categoria ?? "",
    minimo: item?.minimo ?? "",
    quantidadeInicial: "0",
  });
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  function alterar(campo, valor) {
    setForm((f) => ({ ...f, [campo]: valor }));
    setErro("");
  }

  async function enviar(evento) {
    evento.preventDefault();

    if (!form.nome.trim()) return setErro("Informe o nome do item.");
    if (!form.codigo.trim()) return setErro("Informe o código do item.");
    if (!inteiroNaoNegativo(String(form.minimo))) return setErro("O mínimo deve ser um número inteiro, maior ou igual a 0.");
    if (!editando && !inteiroNaoNegativo(form.quantidadeInicial)) {
      return setErro("A quantidade inicial deve ser um número inteiro, maior ou igual a 0.");
    }

    const corpo = {
      nome: form.nome.trim(),
      codigo: form.codigo.trim(),
      categoria: form.categoria.trim(),
      minimo: Number(form.minimo),
    };
    if (!editando) corpo.quantidadeInicial = Number(form.quantidadeInicial);

    setOcupado(true);
    setErro("");
    try {
      await onSalvar(corpo); // se der certo, a tela fecha este modal
    } catch (e) {
      setErro(e.message || "Não foi possível salvar o item."); // ex.: 409 CODIGO_JA_EXISTE
      setOcupado(false);
    }
  }

  return (
    <div className="modal-fundo">
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal-topo">
          <div>
            <h3>{editando ? "Editar item" : "Cadastrar item"}</h3>
            {editando && <p>A quantidade só muda por entrada, saída ou inventário.</p>}
          </div>
          <button type="button" className="modal-fechar" onClick={onFechar} aria-label="Fechar">
            <LuX />
          </button>
        </div>

        <div className="linha-degrade" />

        <form onSubmit={enviar} noValidate>
          <div className="est-corpo">
            <div className="campo">
              <label htmlFor="it-nome">Nome</label>
              <input id="it-nome" type="text" value={form.nome} onChange={(e) => alterar("nome", e.target.value)} />
            </div>

            <div className="est-duas">
              <div className="campo">
                <label htmlFor="it-codigo">Código</label>
                <input id="it-codigo" type="text" value={form.codigo} onChange={(e) => alterar("codigo", e.target.value)} />
              </div>
              <div className="campo">
                <label htmlFor="it-cat">Categoria</label>
                <input
                  id="it-cat"
                  type="text"
                  list="est-categorias"
                  value={form.categoria}
                  onChange={(e) => alterar("categoria", e.target.value)}
                />
                <datalist id="est-categorias">
                  {categorias.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="est-duas">
              <div className="campo">
                <label htmlFor="it-min">Mínimo</label>
                <input
                  id="it-min"
                  type="number"
                  min="0"
                  step="1"
                  value={form.minimo}
                  onChange={(e) => alterar("minimo", e.target.value)}
                />
              </div>
              {!editando && (
                <div className="campo">
                  <label htmlFor="it-qtd">Quantidade inicial</label>
                  <input
                    id="it-qtd"
                    type="number"
                    min="0"
                    step="1"
                    value={form.quantidadeInicial}
                    onChange={(e) => alterar("quantidadeInicial", e.target.value)}
                  />
                </div>
              )}
            </div>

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
              Salvar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default ItemEstoqueModal;