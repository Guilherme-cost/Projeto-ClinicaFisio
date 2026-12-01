import { LuUsers } from "react-icons/lu";

const CORES = [
  ["#8b6bd9", "#6a4cc0"],
  ["#2e78c8", "#1a5ba6"],
  ["#2fb383", "#1b9a5f"],
  ["#f0a41f", "#d9822b"],
  ["#e0607e", "#c23d62"],
];

export const iniciais = (nome = "") =>
  nome
    .replace(/^(Dr\.|Dra\.)\s*/, "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

// Bolinha com as iniciais (ou o ícone de grupo). "chave" define a cor (use o id).
export function Avatar({ nome, grupo = false, chave = 0, tamanho = 44 }) {
  const [de, para] = grupo ? ["#5b6b7b", "#36475a"] : CORES[Math.abs(chave) % CORES.length];
  return (
    <span
      className="chat-avatar"
      style={{ width: tamanho, height: tamanho, background: `linear-gradient(135deg, ${de}, ${para})` }}
      aria-hidden="true"
    >
      {grupo ? <LuUsers /> : iniciais(nome)}
    </span>
  );
}

// "Profissional" -> "profissional" (classe de cor do selo)
const classePerfil = (perfil) =>
  String(perfil ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export function Selo({ perfil }) {
  if (!perfil) return null;
  return <span className={`chat-selo ${classePerfil(perfil)}`}>{perfil}</span>;
}