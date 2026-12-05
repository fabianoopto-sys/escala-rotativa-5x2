-- 003: Mundial Academia — biblioteca, banco de questões, provas, avaliações e aprendizagem.
CREATE TABLE conteudos (
  id TEXT PRIMARY KEY, modulo TEXT NOT NULL, competencia_id TEXT REFERENCES competencias(id),
  titulo TEXT NOT NULL, tipo TEXT NOT NULL CHECK (tipo IN ('texto', 'pdf', 'video', 'foto', 'link', 'manual', 'catalogo', 'procedimento', 'estudo_caso', 'exercicio', 'presencial')),
  corpo TEXT, url TEXT, dificuldade INTEGER NOT NULL DEFAULT 1 CHECK (dificuldade BETWEEN 1 AND 3),
  funcoes TEXT NOT NULL DEFAULT '[]', minutos INTEGER,
  versao INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho', 'revisao', 'aprovado', 'arquivado')),
  autor TEXT, revisor TEXT, aprovado_em TEXT, criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL
);
CREATE TABLE conteudo_versoes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, conteudo_id TEXT NOT NULL REFERENCES conteudos(id),
  versao INTEGER NOT NULL, snapshot TEXT NOT NULL, quando TEXT NOT NULL, usuario_id TEXT
);

CREATE TABLE questoes (
  id TEXT PRIMARY KEY, codigo TEXT NOT NULL UNIQUE, modulo TEXT NOT NULL,
  competencia_id TEXT REFERENCES competencias(id), subcompetencia TEXT,
  dificuldade INTEGER NOT NULL CHECK (dificuldade BETWEEN 1 AND 3),
  tipo TEXT NOT NULL CHECK (tipo IN ('multipla', 'vf', 'situacional', 'associacao', 'pratica', 'aberta')),
  enunciado TEXT NOT NULL, alternativas TEXT NOT NULL DEFAULT '[]', gabarito TEXT NOT NULL DEFAULT 'null',
  justificativa TEXT, referencia TEXT, autor TEXT, revisor TEXT,
  versao INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho', 'revisao', 'aprovado', 'arquivado')),
  usos INTEGER NOT NULL DEFAULT 0, criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL
);
CREATE TABLE questao_versoes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, questao_id TEXT NOT NULL REFERENCES questoes(id),
  versao INTEGER NOT NULL, snapshot TEXT NOT NULL, quando TEXT NOT NULL, usuario_id TEXT, UNIQUE(questao_id, versao)
);

CREATE TABLE provas (
  id TEXT PRIMARY KEY, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('diagnostica', 'direcionada', 'manutencao', 'equivalente')),
  modulo TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'disponivel' CHECK (status IN ('agendada', 'disponivel', 'em_andamento', 'finalizada', 'cancelada')),
  itens TEXT NOT NULL,              -- snapshot imutável (questão, versão, ordem das alternativas, gabarito) — só no servidor
  disponivel_em TEXT, criada_em TEXT NOT NULL, iniciada_em TEXT, finalizada_em TEXT,
  nota REAL, resultado TEXT, pendente_revisao INTEGER NOT NULL DEFAULT 0,
  gerada_por TEXT, plano_origem_id TEXT
);
CREATE INDEX ix_prova_func ON provas(funcionario_id);
-- Impede alterar o snapshot de uma prova finalizada.
CREATE TRIGGER prova_itens_imutaveis BEFORE UPDATE OF itens ON provas
  WHEN OLD.status = 'finalizada' BEGIN SELECT RAISE(ABORT, 'prova finalizada é imutável'); END;
-- A nota só pode ser completada enquanto houver revisão humana pendente (questões abertas/práticas).
CREATE TRIGGER prova_nota_imutavel BEFORE UPDATE OF nota, resultado ON provas
  WHEN OLD.status = 'finalizada' AND OLD.pendente_revisao = 0 BEGIN SELECT RAISE(ABORT, 'prova finalizada é imutável'); END;
CREATE TRIGGER prova_status_final BEFORE UPDATE OF status ON provas
  WHEN OLD.status = 'finalizada' AND NEW.status <> 'finalizada' BEGIN SELECT RAISE(ABORT, 'prova finalizada não pode ser reaberta'); END;
CREATE TABLE respostas (
  prova_id TEXT NOT NULL REFERENCES provas(id), item INTEGER NOT NULL, resposta TEXT NOT NULL,
  salvo_em TEXT NOT NULL, PRIMARY KEY (prova_id, item)
);
CREATE TABLE revisoes_humanas (
  id TEXT PRIMARY KEY, prova_id TEXT NOT NULL REFERENCES provas(id), item INTEGER NOT NULL,
  pontuacao REAL NOT NULL CHECK (pontuacao BETWEEN 0 AND 1), comentario TEXT, avaliador_id TEXT NOT NULL,
  registrado_em TEXT NOT NULL, UNIQUE(prova_id, item)
);

-- Autoavaliação: não compõe nota classificatória.
CREATE TABLE autoavaliacoes (
  id TEXT PRIMARY KEY, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id),
  competencia_id TEXT NOT NULL REFERENCES competencias(id), nivel INTEGER CHECK (nivel BETWEEN 1 AND 5),
  nao_sei INTEGER NOT NULL DEFAULT 0, ciclo TEXT NOT NULL, registrado_em TEXT NOT NULL,
  UNIQUE(funcionario_id, competencia_id, ciclo)
);
-- Avaliação prática e avaliação estruturada da gerência (checklist com evidências).
CREATE TABLE avaliacoes_observadas (
  id TEXT PRIMARY KEY, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('pratica', 'gerencia')), avaliador_id TEXT NOT NULL,
  itens TEXT NOT NULL, observacoes TEXT, ciclo TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho', 'concluida')),
  criada_em TEXT NOT NULL, concluida_em TEXT
);
-- Estilos e preferências de trabalho: não diagnóstico, apoio ao desenvolvimento apenas.
CREATE TABLE estilos_respostas (
  id TEXT PRIMARY KEY, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id),
  metodologia TEXT NOT NULL, versao TEXT NOT NULL, respostas TEXT NOT NULL, ciclo TEXT NOT NULL,
  registrado_em TEXT NOT NULL, UNIQUE(funcionario_id, metodologia, ciclo)
);

CREATE TABLE planos (
  id TEXT PRIMARY KEY, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id),
  prova_id TEXT REFERENCES provas(id), criado_em TEXT NOT NULL,
  itens TEXT NOT NULL, alertas TEXT NOT NULL DEFAULT '[]',
  reavaliar_em TEXT, status TEXT NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'concluido', 'substituido')),
  visivel_funcionario INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE agendamentos (
  id TEXT PRIMARY KEY, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('estudo', 'reavaliacao', 'pratica', 'treinamento_dupla', 'treinamento_coletivo', 'acompanhamento')),
  titulo TEXT NOT NULL, inicio TEXT NOT NULL, fim TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'agendado' CHECK (status IN ('agendado', 'realizado', 'reagendado', 'cancelado')),
  referencia TEXT, motivo TEXT, criado_em TEXT NOT NULL
);
CREATE TABLE solicitacoes_revisao (
  id TEXT PRIMARY KEY, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id), prova_id TEXT, texto TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta', 'respondida')), resposta TEXT,
  criada_em TEXT NOT NULL, respondida_em TEXT
);
-- Sessão de avaliação em equipamento compartilhado (notebook, iPad, tablet).
CREATE TABLE sessoes_avaliacao (
  id TEXT PRIMARY KEY, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id),
  codigo_hash TEXT NOT NULL, prova_id TEXT REFERENCES provas(id),
  etapas TEXT NOT NULL DEFAULT '["autoavaliacao","prova","resultado"]',
  criada_por TEXT NOT NULL, criada_em TEXT NOT NULL, expira_em TEXT NOT NULL,
  usada_em TEXT, encerrada_em TEXT, tentativas INTEGER NOT NULL DEFAULT 0
);
