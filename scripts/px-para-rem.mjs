// Converte "font-size: Npx" em "font-size: N/16 rem" em todos os .css de uma pasta.
// Uso: node scripts/px-para-rem.mjs src
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";

const raiz = process.argv[2] ?? "src";
const arquivos = [];

(function varrer(pasta) {
  for (const nome of readdirSync(pasta)) {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) varrer(caminho);
    else if (extname(nome) === ".css") arquivos.push(caminho);
  }
})(raiz);

let total = 0;

for (const arquivo of arquivos) {
  const original = readFileSync(arquivo, "utf8");
  let convertidos = 0;

  const novo = original.replace(/(font-size\s*:\s*)(\d*\.?\d+)px/g, (_, prefixo, px) => {
    convertidos++;
    const rem = Math.round((Number(px) / 16) * 10000) / 10000;
    return `${prefixo}${rem}rem`;
  });

  if (convertidos > 0) {
    writeFileSync(arquivo, novo);
    total += convertidos;
    console.log(`${arquivo}: ${convertidos} tamanho(s) convertido(s)`);
  }

  // O atalho "font:" com px não é convertido: avisa para conferir à mão
  original.split("\n").forEach((linha, i) => {
    if (/(^|[\s;{])font\s*:[^;]*\d+(\.\d+)?px/.test(linha)) {
      console.log(`  ATENÇÃO ${arquivo}:${i + 1} usa "font:" com px -> ${linha.trim()}`);
    }
  });
}

console.log(`Pronto: ${total} tamanho(s) de fonte em ${arquivos.length} arquivo(s).`);