-- 009 (BETA 0.6): DSR × segundo dia de folga, sincronização semiautomática (leitura) com a escala,
-- estrutura pedagógica da Academia Mundial (Escola → Trilha → Curso → Módulo → Aula → Atividade → Avaliação → Certificação),
-- materiais com arquivos privados, progresso de estudo e novos tipos de conteúdo. Nenhum dado existente é apagado.
PRAGMA defer_foreign_keys = ON;

-- §1 Descanso: o que veio da escala (a 2.36 não distingue → 'nao_identificada') e a classificação humana, à parte e imutável.
ALTER TABLE escala_dias ADD COLUMN descanso TEXT CHECK (descanso IN ('dsr', 'segunda_folga', 'nao_identificada'));
UPDATE escala_dias SET descanso = 'nao_identificada' WHERE situacao = 'folga';
CREATE TABLE escala_descansos (
  id TEXT PRIMARY KEY, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id), data TEXT NOT NULL,
  descanso TEXT NOT NULL CHECK (descanso IN ('dsr', 'segunda_folga', 'nao_identificada')),
  justificativa TEXT NOT NULL, classificado_por TEXT, classificado_em TEXT NOT NULL
);
CREATE INDEX ix_esc_desc ON escala_descansos(funcionario_id, data, classificado_em);
CREATE TRIGGER escala_descansos_imutavel BEFORE UPDATE ON escala_descansos BEGIN SELECT RAISE(ABORT, 'Classificação de descanso é imutável: registre uma nova.'); END;
CREATE TRIGGER escala_descansos_sem_exclusao BEFORE DELETE ON escala_descansos BEGIN SELECT RAISE(ABORT, 'Classificação de descanso não pode ser excluída.'); END;

-- §2 Sincronização semiautomática: cada versão detectada da escala fica PENDENTE até confirmação humana.
ALTER TABLE escala_importacoes ADD COLUMN verificado_em TEXT;
ALTER TABLE escala_importacoes ADD COLUMN atualizado_na_fonte TEXT;
ALTER TABLE escala_importacoes ADD COLUMN sincronizacao_id TEXT;
CREATE TABLE escala_sincronizacoes (
  id TEXT PRIMARY KEY, estabelecimento_id TEXT NOT NULL REFERENCES estabelecimentos(id),
  origem TEXT NOT NULL CHECK (origem IN ('pasta', 'envio')), arquivo TEXT, hash TEXT NOT NULL, conteudo TEXT NOT NULL,
  versao_escala TEXT, atualizado_na_fonte TEXT, periodo_inicio TEXT, periodo_fim TEXT, resumo TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pendente', 'aplicada', 'descartada', 'substituida')),
  detectado_em TEXT NOT NULL, decidido_por TEXT, decidido_em TEXT, motivo TEXT, importacao_id TEXT REFERENCES escala_importacoes(id)
);
CREATE INDEX ix_esc_sinc ON escala_sincronizacoes(estabelecimento_id, status, detectado_em);

-- §8 Arquivos privados dos materiais (imagens e PDFs), guardados fora do repositório (pasta de dados).
CREATE TABLE acad_arquivos (
  id TEXT PRIMARY KEY, nome TEXT NOT NULL, mime TEXT NOT NULL, tamanho INTEGER NOT NULL, sha256 TEXT NOT NULL,
  caminho TEXT NOT NULL, criado_por TEXT, criado_em TEXT NOT NULL
);

-- §8 Conteúdos: novos tipos (exemplo prático, checklist prático, referência; "foto" = imagem), arquivo, objetivos e referências.
CREATE TABLE _conteudos_copia AS SELECT * FROM conteudos;
DROP TABLE conteudos;
CREATE TABLE conteudos (
  id TEXT PRIMARY KEY, modulo TEXT NOT NULL, competencia_id TEXT REFERENCES competencias(id),
  titulo TEXT NOT NULL, tipo TEXT NOT NULL CHECK (tipo IN ('texto', 'pdf', 'video', 'foto', 'link', 'manual', 'catalogo', 'procedimento', 'estudo_caso', 'exercicio', 'presencial', 'exemplo', 'checklist', 'referencia')),
  corpo TEXT, url TEXT, dificuldade INTEGER NOT NULL DEFAULT 1 CHECK (dificuldade BETWEEN 1 AND 3),
  funcoes TEXT NOT NULL DEFAULT '[]', minutos INTEGER,
  versao INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho', 'revisao', 'aprovado', 'arquivado')),
  autor TEXT, revisor TEXT, aprovado_em TEXT, criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL,
  arquivo_id TEXT REFERENCES acad_arquivos(id), objetivos TEXT, referencias TEXT
);
INSERT INTO conteudos (id, modulo, competencia_id, titulo, tipo, corpo, url, dificuldade, funcoes, minutos, versao, status, autor, revisor, aprovado_em, criado_em, atualizado_em)
  SELECT id, modulo, competencia_id, titulo, tipo, corpo, url, dificuldade, funcoes, minutos, versao, status, autor, revisor, aprovado_em, criado_em, atualizado_em FROM _conteudos_copia;
DROP TABLE _conteudos_copia;

-- §6 Estrutura pedagógica configurável.
CREATE TABLE acad_escolas (
  id TEXT PRIMARY KEY, codigo TEXT NOT NULL UNIQUE, nome TEXT NOT NULL, descricao TEXT, ordem INTEGER NOT NULL DEFAULT 0,
  ativo INTEGER NOT NULL DEFAULT 1, criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL
);
CREATE TABLE acad_nos (
  id TEXT PRIMARY KEY, escola_id TEXT NOT NULL REFERENCES acad_escolas(id), pai_id TEXT REFERENCES acad_nos(id),
  nivel TEXT NOT NULL CHECK (nivel IN ('trilha', 'curso', 'modulo', 'aula', 'atividade', 'avaliacao', 'certificacao')),
  titulo TEXT NOT NULL, descricao TEXT, objetivos TEXT, prerequisitos TEXT NOT NULL DEFAULT '[]', carga_min INTEGER,
  criterios TEXT, funcoes TEXT NOT NULL DEFAULT '[]', competencias TEXT NOT NULL DEFAULT '[]', obrigatoria_para TEXT NOT NULL DEFAULT '[]',
  modelo INTEGER NOT NULL DEFAULT 0, ordem INTEGER NOT NULL DEFAULT 0, versao INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho', 'revisao', 'aprovado', 'arquivado')),
  origem TEXT NOT NULL DEFAULT 'manual' CHECK (origem IN ('manual', 'migracao', 'importacao', 'modelo')),
  autor TEXT, revisor TEXT, aprovado_em TEXT, criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL
);
CREATE INDEX ix_acad_nos_pai ON acad_nos(escola_id, pai_id, ordem);
CREATE TABLE acad_no_versoes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, no_id TEXT NOT NULL REFERENCES acad_nos(id), versao INTEGER NOT NULL,
  evento TEXT NOT NULL, snapshot TEXT NOT NULL, quando TEXT NOT NULL, usuario_id TEXT
);
CREATE TRIGGER acad_no_versoes_imutavel BEFORE UPDATE ON acad_no_versoes BEGIN SELECT RAISE(ABORT, 'Histórico de versões é imutável.'); END;
CREATE TRIGGER acad_no_versoes_sem_exclusao BEFORE DELETE ON acad_no_versoes BEGIN SELECT RAISE(ABORT, 'Histórico de versões não pode ser excluído.'); END;
-- Materiais vinculados (conteúdos e questões existentes continuam nas próprias tabelas, com versões e status próprios).
CREATE TABLE acad_materiais (
  id TEXT PRIMARY KEY, no_id TEXT NOT NULL REFERENCES acad_nos(id), tipo TEXT NOT NULL CHECK (tipo IN ('conteudo', 'questao')),
  ref_id TEXT NOT NULL, ordem INTEGER NOT NULL DEFAULT 0, criado_em TEXT NOT NULL, UNIQUE (no_id, tipo, ref_id)
);
-- Progresso de ESTUDO autodeclarado (não conclui treinamento, não altera nível de competência nem emite certificado).
CREATE TABLE acad_progresso (
  funcionario_id TEXT NOT NULL REFERENCES funcionarios(id), no_id TEXT NOT NULL REFERENCES acad_nos(id),
  status TEXT NOT NULL CHECK (status IN ('iniciada', 'concluida')), iniciado_em TEXT NOT NULL, concluido_em TEXT,
  PRIMARY KEY (funcionario_id, no_id)
);
