'use strict';
// Gestão da chave de backup (RC1 §7). Nunca imprime nem envia a chave: mostra só a IMPRESSÃO (identificador de 16 caracteres).
// Uso (na pasta plataforma):
//   node ferramentas/chave_backup.js impressao            → impressão da chave em uso (arquivo ou variável de ambiente)
//   node ferramentas/chave_backup.js gerar [arquivo]      → gera chave nova SÓ se o arquivo não existir (nunca sobrescreve)
//   node ferramentas/chave_backup.js listar               → backups e a impressão da chave de cada um (✔ = abre com a chave atual)
//   node ferramentas/chave_backup.js conferir <nome.mbk>  → decifra e confere integralmente um backup com a chave atual
// Variáveis: BANCO (define a pasta de dados), MUNDIAL_CHAVE_BACKUP, MUNDIAL_ARQUIVO_CHAVE_BACKUP.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const BK = require('../src/modulos/backup');

function executar(argv, { dirDados = path.dirname(process.env.BANCO || path.join(__dirname, '..', 'dados', 'plataforma.db')), log = console.log } = {}) {
  const [cmd, arg] = argv;
  const pasta = path.join(dirDados, 'backups');
  if (cmd === 'impressao') { const k = BK.obterChave({ dirDados, criar: false }); log(`Chave em uso: ${k.origem}${k.arquivo ? ` (${k.arquivo})` : ''} — impressão ${k.impressao}`); return k.impressao; }
  if (cmd === 'gerar') {
    const arq = arg || process.env.MUNDIAL_ARQUIVO_CHAVE_BACKUP || path.join(dirDados, 'chaves', 'backup.key');
    if (fs.existsSync(arq)) throw new Error(`Já existe uma chave em ${arq}. Ela não será sobrescrita (os backups feitos com ela ficariam ilegíveis).`);
    fs.mkdirSync(path.dirname(arq), { recursive: true });
    const k = crypto.randomBytes(32); fs.writeFileSync(arq, k.toString('base64') + '\n', { flag: 'wx', mode: 0o600 });
    log(`Chave nova gravada em ${arq} — impressão ${BK.impressao(k)}. Guarde uma cópia SEPARADA dos backups (ex.: pendrive no cofre) e faça um backup novo agora.`);
    return BK.impressao(k);
  }
  if (cmd === 'listar') {
    let atual = null; try { atual = BK.obterChave({ dirDados, criar: false }).impressao; } catch { /* sem chave */ }
    const itens = (fs.existsSync(pasta) ? fs.readdirSync(pasta) : []).filter(n => n.endsWith('.mbk')).sort().map(n => {
      try { const { cab } = BK.lerCabecalho(fs.readFileSync(path.join(pasta, n))); return { arquivo: n, impressao: cab.impressaoChave, abre: cab.impressaoChave === atual }; }
      catch { return { arquivo: n, impressao: '?', abre: false }; }
    });
    for (const i of itens) log(`${i.abre ? '✔' : '✖'} ${i.arquivo}  chave ${i.impressao}`);
    log(`Chave atual: ${atual || 'não encontrada'}`); return itens;
  }
  if (cmd === 'conferir') {
    if (!arg || path.basename(arg) !== arg) throw new Error('Informe só o nome do arquivo de backup (sem pasta).');
    const k = BK.obterChave({ dirDados, criar: false }), r = BK.validar(fs.readFileSync(path.join(pasta, arg)), { chave: k.chave });
    log(`Backup ${arg} íntegro e legível com a chave ${k.impressao}.`); return r;
  }
  throw new Error('Comandos: impressao | gerar [arquivo] | listar | conferir <nome.mbk>');
}
if (require.main === module) { try { executar(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exitCode = 1; } }
module.exports = { executar };
