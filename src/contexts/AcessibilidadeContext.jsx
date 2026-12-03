import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const CHAVE = "fisiocore:acessibilidade";
const TEMAS = ["auto", "claro", "escuro"];
export const PASSOS_FONTE = [100, 115, 130, 150];
const PADRAO = { tema: "auto", contraste: false, fonte: 100 };

// Lê o que foi salvo. Qualquer valor inválido volta ao padrão.
function ler() {
  try {
    const bruto = JSON.parse(localStorage.getItem(CHAVE));
    if (!bruto || typeof bruto !== "object") return { ...PADRAO };
    return {
      tema: TEMAS.includes(bruto.tema) ? bruto.tema : PADRAO.tema,
      contraste: bruto.contraste === true,
      fonte: PASSOS_FONTE.includes(bruto.fonte) ? bruto.fonte : PADRAO.fonte,
    };
  } catch {
    return { ...PADRAO };
  }
}

function gravar(estado) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(estado));
  } catch {
    /* sem storage: a escolha vale só até recarregar */
  }
}

const sistemaEscuro = () =>
  typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: dark)").matches;

// Aplica na tag <html>. Esta lógica também está no script do index.html: mantenha as duas iguais.
function aplicar(estado) {
  const html = document.documentElement;
  const efetivo = estado.tema === "auto" ? (sistemaEscuro() ? "escuro" : "claro") : estado.tema;
  html.setAttribute("data-tema", efetivo);
  if (estado.contraste) html.setAttribute("data-contraste", "alto");
  else html.removeAttribute("data-contraste");
  html.style.fontSize = `${estado.fonte}%`;
}

const AcessibilidadeContext = createContext(null);

export function AcessibilidadeProvider({ children }) {
  const [estado, setEstado] = useState(ler);

  // Aplica e salva a cada mudança
  useEffect(() => {
    aplicar(estado);
    gravar(estado);
  }, [estado]);

  // Em "Automático", acompanha o sistema operacional enquanto o site está aberto
  useEffect(() => {
    if (estado.tema !== "auto" || typeof window.matchMedia !== "function") return undefined;
    const lista = window.matchMedia("(prefers-color-scheme: dark)");
    const aoMudar = () => aplicar(estado);
    lista.addEventListener("change", aoMudar);
    return () => lista.removeEventListener("change", aoMudar);
  }, [estado]);

  const definirTema = useCallback((tema) => {
    if (TEMAS.includes(tema)) setEstado((e) => ({ ...e, tema }));
  }, []);

  const alternarContraste = useCallback(() => setEstado((e) => ({ ...e, contraste: !e.contraste })), []);

  const aumentarFonte = useCallback(
    () =>
      setEstado((e) => {
        const i = PASSOS_FONTE.indexOf(e.fonte);
        return { ...e, fonte: PASSOS_FONTE[Math.min(i + 1, PASSOS_FONTE.length - 1)] };
      }),
    []
  );

  const diminuirFonte = useCallback(
    () =>
      setEstado((e) => {
        const i = PASSOS_FONTE.indexOf(e.fonte);
        return { ...e, fonte: PASSOS_FONTE[Math.max(i - 1, 0)] };
      }),
    []
  );

  const redefinirFonte = useCallback(() => setEstado((e) => ({ ...e, fonte: 100 })), []);
  const restaurarPadroes = useCallback(() => setEstado({ ...PADRAO }), []);

  const valor = useMemo(
    () => ({
      ...estado,
      definirTema,
      alternarContraste,
      aumentarFonte,
      diminuirFonte,
      redefinirFonte,
      restaurarPadroes,
    }),
    [estado, definirTema, alternarContraste, aumentarFonte, diminuirFonte, redefinirFonte, restaurarPadroes]
  );

  return <AcessibilidadeContext.Provider value={valor}>{children}</AcessibilidadeContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAcessibilidade() {
  const ctx = useContext(AcessibilidadeContext);
  if (!ctx) throw new Error("useAcessibilidade precisa estar dentro de AcessibilidadeProvider.");
  return ctx;
}