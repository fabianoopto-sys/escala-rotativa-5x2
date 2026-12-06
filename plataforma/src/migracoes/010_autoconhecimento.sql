-- 010: Metodologia Mundial de Autoconhecimento (Meu Espelho Profissional). Registros individuais protegidos.
-- Instrumento versionado: só o administrador aprova; sem aprovação, a autoavaliação não é exigida nem aplicada.
CREATE TABLE auto_instrumentos (
  id TEXT PRIMARY KEY, codigo TEXT NOT NULL, versao INTEGER NOT NULL, titulo TEXT NOT NULL, orientacao TEXT,
  itens TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho', 'aprovado', 'arquivado')),
  aprovado_por TEXT, aprovado_em TEXT, criado_em TEXT NOT NULL, UNIQUE(codigo, versao)
);
CREATE TRIGGER auto_instr_itens_imutaveis BEFORE UPDATE OF itens ON auto_instrumentos WHEN OLD.status <> 'rascunho'
BEGIN SELECT RAISE(ABORT, 'instrumento aprovado é imutável: crie nova versão'); END;

-- Autoavaliações (inicial e reautoavaliações). Depois de enviada, nada muda (preserva data e conteúdo originais).
CREATE TABLE auto_avaliacoes (
  id TEXT PRIMARY KEY, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id),
  instrumento_id TEXT NOT NULL REFERENCES auto_instrumentos(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('inicial', 'reautoavaliacao')),
  estabelecimento_id TEXT, funcao_id TEXT, competencias TEXT NOT NULL DEFAULT '[]',
  respostas TEXT NOT NULL DEFAULT '{}', status TEXT NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho', 'enviada')),
  antes_marco_zero INTEGER NOT NULL DEFAULT 0, iniciada_em TEXT NOT NULL, enviada_em TEXT
);
CREATE INDEX ix_auto_av_func ON auto_avaliacoes(funcionario_id, status);
CREATE TRIGGER auto_av_imutavel BEFORE UPDATE ON auto_avaliacoes WHEN OLD.status = 'enviada'
BEGIN SELECT RAISE(ABORT, 'autoavaliação enviada é imutável'); END;
CREATE TRIGGER auto_av_sem_exclusao BEFORE DELETE ON auto_avaliacoes WHEN OLD.status = 'enviada'
BEGIN SELECT RAISE(ABORT, 'autoavaliação enviada não pode ser excluída'); END;

-- Reflexões curtas ao longo da aprendizagem (opcionais).
CREATE TABLE auto_reflexoes (
  id TEXT PRIMARY KEY, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id),
  momento TEXT NOT NULL CHECK (momento IN ('antes_modulo', 'apos_conteudo', 'apos_exercicio', 'apos_avaliacao', 'apos_pratica', 'apos_feedback', 'antes_reavaliacao')),
  referencia TEXT, competencia_id TEXT REFERENCES competencias(id), pergunta TEXT NOT NULL, resposta TEXT NOT NULL, registrado_em TEXT NOT NULL
);
CREATE UNIQUE INDEX ux_auto_reflexao ON auto_reflexoes(funcionario_id, momento, referencia) WHERE referencia IS NOT NULL;
CREATE TRIGGER auto_refl_imutavel BEFORE UPDATE ON auto_reflexoes BEGIN SELECT RAISE(ABORT, 'reflexão registrada é imutável'); END;
CREATE TRIGGER auto_refl_sem_exclusao BEFORE DELETE ON auto_reflexoes BEGIN SELECT RAISE(ABORT, 'reflexão registrada não pode ser excluída'); END;

-- Feedbacks educativos registrados pela liderança (texto editável antes do registro; depois, imutável).
-- Única alteração permitida: o funcionário registrar ciência uma vez.
CREATE TABLE auto_feedbacks (
  id TEXT PRIMARY KEY, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id), autor_id TEXT NOT NULL,
  competencia_id TEXT REFERENCES competencias(id), tipo TEXT NOT NULL, partes TEXT NOT NULL, acoes TEXT NOT NULL DEFAULT '[]',
  dados TEXT NOT NULL, prazo TEXT, proxima_avaliacao TEXT, metodologia_versao INTEGER NOT NULL,
  agendamento_id TEXT REFERENCES agendamentos(id), registrado_em TEXT NOT NULL, ciencia_em TEXT
);
CREATE INDEX ix_auto_fb_func ON auto_feedbacks(funcionario_id);
CREATE TRIGGER auto_fb_imutavel BEFORE UPDATE ON auto_feedbacks
  WHEN NOT (OLD.ciencia_em IS NULL AND NEW.ciencia_em IS NOT NULL AND NEW.partes = OLD.partes AND NEW.dados = OLD.dados AND NEW.acoes = OLD.acoes
    AND NEW.tipo = OLD.tipo AND IFNULL(NEW.prazo, '') = IFNULL(OLD.prazo, '') AND NEW.registrado_em = OLD.registrado_em)
BEGIN SELECT RAISE(ABORT, 'feedback registrado é imutável'); END;
CREATE TRIGGER auto_fb_sem_exclusao BEFORE DELETE ON auto_feedbacks BEGIN SELECT RAISE(ABORT, 'feedback registrado não pode ser excluído'); END;
