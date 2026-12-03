import { useEffect, useId, useRef, useState } from "react";
import { LuMonitor, LuMoon, LuRotateCcw, LuSun, LuX } from "react-icons/lu";
import { PASSOS_FONTE, useAcessibilidade } from "../contexts/AcessibilidadeContext";
import "./PainelAcessibilidade.css";

function IconeAcessibilidade() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="16" cy="4" r="1" />
      <path d="m18 19 1-7-6 1" />
      <path d="m5 8 3-3 5.5 3-2.36 3.5" />
      <path d="M4.24 14.5a5 5 0 0 0 6.88 6" />
      <path d="M13.76 17.5a5 5 0 0 0-6.88-6" />
    </svg>
  );
}

const TEMAS = [
  { valor: "auto", rotulo: "Automático", icone: <LuMonitor aria-hidden="true" /> },
  { valor: "claro", rotulo: "Claro", icone: <LuSun aria-hidden="true" /> },
  { valor: "escuro", rotulo: "Escuro", icone: <LuMoon aria-hidden="true" /> },
];

const SELETOR_FOCO =
  'button:not([disabled]), input:not([disabled]), [href], select:not([disabled]), [tabindex]:not([tabindex="-1"])';

// fixo: usado na tela de login, onde o Layout (e o cabeçalho) não aparece
function PainelAcessibilidade({ fixo = false }) {
  const {
    tema,
    contraste,
    fonte,
    definirTema,
    alternarContraste,
    aumentarFonte,
    diminuirFonte,
    redefinirFonte,
    restaurarPadroes,
  } = useAcessibilidade();

  const [aberto, setAberto] = useState(false);
  const botaoRef = useRef(null);
  const painelRef = useRef(null);
  const idPainel = useId();
  const idContraste = useId();

  function fechar() {
    setAberto(false);
    botaoRef.current?.focus();
  }

  // Ao abrir, leva o foco para dentro do painel
  useEffect(() => {
    if (!aberto) return;
    const marcado = painelRef.current?.querySelector("input[type=radio]:checked");
    (marcado ?? painelRef.current?.querySelector(SELETOR_FOCO))?.focus();
  }, [aberto]);

  // Clicar fora fecha
  useEffect(() => {
    if (!aberto) return undefined;
    function aoClicar(e) {
      if (painelRef.current?.contains(e.target) || botaoRef.current?.contains(e.target)) return;
      setAberto(false);
    }
    document.addEventListener("mousedown", aoClicar);
    return () => document.removeEventListener("mousedown", aoClicar);
  }, [aberto]);

  // Esc fecha. Tab fica dentro do painel enquanto ele está aberto.
  function aoTeclar(e) {
    if (e.key === "Escape") {
      e.stopPropagation();
      fechar();
      return;
    }
    if (e.key !== "Tab") return;

    const itens = [...painelRef.current.querySelectorAll(SELETOR_FOCO)].filter((el) => el.offsetParent !== null);
    if (itens.length === 0) return;
    const primeiro = itens[0];
    const ultimo = itens[itens.length - 1];

    if (e.shiftKey && document.activeElement === primeiro) {
      e.preventDefault();
      ultimo.focus();
    } else if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault();
      primeiro.focus();
    }
  }

  return (
    <div className={`acess ${fixo ? "acess-fixo" : ""}`}>
      <button
        ref={botaoRef}
        type="button"
        className="acess-botao"
        aria-label="Acessibilidade"
        aria-expanded={aberto}
        aria-controls={idPainel}
        title="Acessibilidade"
        onClick={() => setAberto((v) => !v)}
      >
        <IconeAcessibilidade />
      </button>

      {aberto && (
        <div
          ref={painelRef}
          id={idPainel}
          className="acess-painel"
          role="dialog"
          aria-label="Opções de acessibilidade"
          onKeyDown={aoTeclar}
        >
          <div className="acess-topo">
            <strong>Acessibilidade</strong>
            <button type="button" className="acess-fechar" onClick={fechar} aria-label="Fechar">
              <LuX aria-hidden="true" />
            </button>
          </div>

          <fieldset className="acess-grupo">
            <legend>Tema</legend>
            <div className="acess-temas">
              {TEMAS.map((t) => (
                <label key={t.valor} className={`acess-opcao ${tema === t.valor ? "marcada" : ""}`}>
                  <input
                    type="radio"
                    name="acess-tema"
                    value={t.valor}
                    checked={tema === t.valor}
                    onChange={() => definirTema(t.valor)}
                  />
                  {t.icone}
                  <span>{t.rotulo}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="acess-grupo">
            <div className="acess-linha">
              <span id={idContraste}>Alto contraste</span>
              <button
                type="button"
                role="switch"
                aria-checked={contraste}
                aria-labelledby={idContraste}
                className={`acess-switch ${contraste ? "ligado" : ""}`}
                onClick={alternarContraste}
              >
                <i />
              </button>
            </div>
            {contraste && <small className="acess-nota">O alto contraste substitui o tema escolhido.</small>}
          </div>

          <div className="acess-grupo">
            <div className="acess-rotulo">Tamanho do texto</div>
            <div className="acess-fonte">
              <button
                type="button"
                className="acess-btn"
                aria-label="Diminuir texto"
                onClick={diminuirFonte}
                disabled={fonte <= PASSOS_FONTE[0]}
              >
                A−
              </button>
              <span className="acess-percentual" aria-live="polite">
                {fonte}%
              </span>
              <button
                type="button"
                className="acess-btn"
                aria-label="Aumentar texto"
                onClick={aumentarFonte}
                disabled={fonte >= PASSOS_FONTE[PASSOS_FONTE.length - 1]}
              >
                A+
              </button>
              <button type="button" className="acess-btn texto" onClick={redefinirFonte} disabled={fonte === 100}>
                Redefinir
              </button>
            </div>
          </div>

          <div className="acess-rodape">
            <button type="button" className="acess-btn texto" onClick={restaurarPadroes}>
              <LuRotateCcw aria-hidden="true" /> Restaurar padrões
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default PainelAcessibilidade;