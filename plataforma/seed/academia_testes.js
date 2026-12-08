'use strict';
// Academia 1.3 (preparação da Fase 3) — AMBIENTE DE TESTES DA ACADEMIA: base, pasta de dados, backups e porta exclusivos.
// - Conteúdo da Academia igual ao de uma implantação real (carga base, conteúdo preliminar e banco de questões do código, tudo
//   na situação inicial: nada aprovado por simulação). É a "base de destino" das futuras cargas pedagógicas em homologação.
// - Pessoas e usuários EXCLUSIVAMENTE fictícios ("… (teste)"), com senhas aleatórias gravadas só na pasta de dados (fora do Git).
// - A base recebe a marca "academia_testes": nunca abre como demonstração nem como produção (e vice-versa).
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { gravarConfig, agora } = require('../src/db');
const { carregarBase } = require('./base');
const auth = require('../src/auth');
const cadastro = require('../src/modulos/cadastro');

const ARQUIVO_ACESSO = 'ACESSO_INICIAL.txt';
const senhaAleatoria = () => `${crypto.randomBytes(12).toString('base64url')}a7`; // ≥ 10 caracteres, letras e números

// Antes de abrir: se o arquivo já existe, precisa estar marcado como ambiente de testes da Academia (nada é migrado antes disso).
function conferirAntesDeAbrir(arquivoBanco) {
  const nome = path.basename(String(arquivoBanco || ''));
  if (['plataforma.db', 'demonstracao.db'].includes(nome)) throw new Error(`Separação de ambientes: o ambiente de testes da Academia não usa o arquivo ${nome}. Use a pasta dados/academia_testes.`);
  if (arquivoBanco === ':memory:' || !fs.existsSync(arquivoBanco)) return;
  const { DatabaseSync } = require('node:sqlite');
  let marca = null;
  const d = new DatabaseSync(arquivoBanco, { readOnly: true });
  try { marca = JSON.parse(d.prepare("SELECT valor FROM config WHERE chave = 'ambiente_base'").get()?.valor || 'null'); } catch { marca = null; } finally { d.close(); }
  if (marca !== 'academia_testes') throw new Error('Separação de ambientes: este arquivo não é uma base do ambiente de testes da Academia. Ele NÃO foi aberto nem alterado.');
}

function popular(db, { dirDados = null, porta = 8095 } = {}) {
  const b = carregarBase(db, { aprovarDemo: false });
  gravarConfig(db, 'ambiente_base', 'academia_testes');
  gravarConfig(db, 'comunicacao', { linkBase: `http://localhost:${porta}` });
  const pessoas = [ // [nome, loja, função]
    ['Gerente (teste)', 'loja1', 'Gerente'], ['Avaliador (teste)', 'loja1', 'Ótico'],
    ['Colaborador A (teste)', 'loja1', 'Vendedor'], ['Colaborador B (teste)', 'loja2', 'Vendedor'],
  ];
  const ids = {};
  for (const [nome, loja, funcao] of pessoas) {
    const f = cadastro.salvarFuncionario(db, { nome, estabelecimento_id: b[loja], funcao_id: b.funcoes[funcao], admissao: '2025-01-06', time_almoco: '', jornada_entrada: '08:00', jornada_saida: '18:00', jornada_intervalo_min: 96 });
    ids[nome] = f.id;
  }
  const usuarios = [
    { login: 'admin.academia', nome: 'Administração (teste)', papel: 'admin' },
    { login: 'gerente.academia', nome: 'Gerente (teste)', papel: 'gerente', estabelecimentoId: b.loja1, funcionarioId: ids['Gerente (teste)'] },
    { login: 'avaliador.academia', nome: 'Avaliador (teste)', papel: 'avaliador', estabelecimentoId: b.loja1, funcionarioId: ids['Avaliador (teste)'] },
    { login: 'colaborador.academia', nome: 'Colaborador A (teste)', papel: 'funcionario', funcionarioId: ids['Colaborador A (teste)'] },
  ];
  const linhas = [];
  for (const u of usuarios) { const senha = senhaAleatoria(); auth.criarUsuario(db, { ...u, senha }); linhas.push(`${u.login.padEnd(22)} ${senha}   (${u.papel})`); }
  gravarConfig(db, 'academia_testes', { criado_em: agora(), observacao: 'Ambiente de testes da Academia: dados fictícios; nunca vira produção.' });
  if (dirDados) fs.writeFileSync(path.join(dirDados, ARQUIVO_ACESSO), [
    'AMBIENTE DE TESTES DA ACADEMIA MUNDIAL — dados fictícios (não use dados reais).',
    `Endereço: http://localhost:${porta}`, '', 'Usuários de teste (senhas aleatórias geradas na criação desta base):', ...linhas, '',
    'Este arquivo fica somente nesta pasta (fora do Git). Para recriar o ambiente, apague a pasta dados/academia_testes inteira e inicie de novo.', ''].join('\r\n'), { encoding: 'utf8', mode: 0o600 });
  return { ids, usuarios: usuarios.map(u => u.login) };
}

module.exports = { popular, conferirAntesDeAbrir, ARQUIVO_ACESSO };
