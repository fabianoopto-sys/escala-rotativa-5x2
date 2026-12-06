-- BETA 0.8 — Matriz pedagógica editável: escola/trilha/curso × função/loja/pessoa, com vigência e justificativa.
-- Aplicação: obrigatório, recomendado, opcional ou não aplicável. Regras nunca são apagadas; só têm a vigência encerrada.
CREATE TABLE acad_matriz (
  id TEXT PRIMARY KEY,
  escola_id TEXT REFERENCES acad_escolas(id),
  no_id TEXT REFERENCES acad_nos(id),
  funcao_id TEXT REFERENCES funcoes(id),
  estabelecimento_id TEXT REFERENCES estabelecimentos(id),
  funcionario_id TEXT REFERENCES funcionarios(id),
  aplicacao TEXT NOT NULL CHECK (aplicacao IN ('obrigatorio', 'recomendado', 'opcional', 'nao_aplicavel')),
  vigencia_inicio TEXT NOT NULL,
  vigencia_fim TEXT,
  justificativa TEXT NOT NULL,
  preliminar INTEGER NOT NULL DEFAULT 0,
  criado_por TEXT, criado_em TEXT NOT NULL,
  encerrado_por TEXT, encerrado_em TEXT,
  CHECK ((escola_id IS NULL) <> (no_id IS NULL))
);
CREATE INDEX ix_acad_matriz_alvo ON acad_matriz(escola_id, no_id);
CREATE TRIGGER acad_matriz_sem_exclusao BEFORE DELETE ON acad_matriz BEGIN SELECT RAISE(ABORT, 'Regra da matriz pedagógica é imutável: encerre a vigência.'); END;
CREATE TRIGGER acad_matriz_so_encerrar BEFORE UPDATE ON acad_matriz
  WHEN NEW.id <> OLD.id OR NEW.escola_id IS NOT OLD.escola_id OR NEW.no_id IS NOT OLD.no_id OR NEW.funcao_id IS NOT OLD.funcao_id
    OR NEW.estabelecimento_id IS NOT OLD.estabelecimento_id OR NEW.funcionario_id IS NOT OLD.funcionario_id OR NEW.aplicacao <> OLD.aplicacao
    OR NEW.vigencia_inicio <> OLD.vigencia_inicio OR NEW.justificativa <> OLD.justificativa OR OLD.vigencia_fim IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'Regra da matriz pedagógica é imutável: somente o encerramento da vigência é permitido (uma vez).'); END;
