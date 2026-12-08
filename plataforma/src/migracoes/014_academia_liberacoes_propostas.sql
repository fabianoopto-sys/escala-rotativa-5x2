-- Academia 1.3 (preparação da Fase 3) — somente ACRESCENTA estruturas; nenhum dado existente é alterado.
-- 1) Liberação administrativa EM LOTE (RR4): o lote registra pacote, filtros, quantidade, justificativa, responsável e data;
--    cada item continua tendo a sua liberação individual (acad_liberacoes), presa ao hash exato do conteúdo.
--    A liberação vale SOMENTE para importação: não aprova (pedagogia) nem publica (situação "aprovado" segue exclusiva da administração).
-- 2) Propostas de melhoria da gerência (D-A7): a gerência consulta e propõe; edição, aprovação e publicação são da administração.

CREATE TABLE acad_liberacao_lotes (
  id TEXT PRIMARY KEY,
  finalidade TEXT NOT NULL DEFAULT 'importacao' CHECK (finalidade = 'importacao'),
  pacote_id TEXT, pacote_versao TEXT, hash_pacote TEXT NOT NULL,
  filtros TEXT NOT NULL,               -- JSON: escola, curso, tipo, portão usados na seleção
  quantidade INTEGER NOT NULL CHECK (quantidade > 0),
  justificativa TEXT NOT NULL,
  liberado_por TEXT, liberado_por_id TEXT, criado_em TEXT NOT NULL
);
CREATE TRIGGER acad_liberacao_lotes_imutavel BEFORE UPDATE ON acad_liberacao_lotes BEGIN SELECT RAISE(ABORT, 'Lote de liberação é imutável'); END;
CREATE TRIGGER acad_liberacao_lotes_sem_exclusao BEFORE DELETE ON acad_liberacao_lotes BEGIN SELECT RAISE(ABORT, 'Lote de liberação não pode ser excluído'); END;

-- Liberações individuais passam a indicar o lote (NULL = liberação individual) e a finalidade (sempre importação).
ALTER TABLE acad_liberacoes ADD COLUMN lote_id TEXT REFERENCES acad_liberacao_lotes(id);
ALTER TABLE acad_liberacoes ADD COLUMN finalidade TEXT NOT NULL DEFAULT 'importacao' CHECK (finalidade = 'importacao');
CREATE INDEX ix_acad_liberacoes_lote ON acad_liberacoes(lote_id);

CREATE TABLE acad_propostas (
  id TEXT PRIMARY KEY,
  item_tipo TEXT NOT NULL CHECK (item_tipo IN ('no', 'material', 'questao', 'geral')),
  item_ref TEXT,                       -- chave do nó ou código do material/questão (NULL em proposta geral)
  item_titulo TEXT,
  texto TEXT NOT NULL,
  autor_id TEXT NOT NULL, autor_nome TEXT, estabelecimento_id TEXT,
  criada_em TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta', 'acolhida', 'recusada')),
  resposta TEXT, respondida_por TEXT, respondida_por_id TEXT, respondida_em TEXT
);
CREATE INDEX ix_acad_propostas_status ON acad_propostas(status, criada_em);
-- Texto, autor e item nunca mudam; a resposta é registrada uma única vez (de "aberta" para "acolhida" ou "recusada").
CREATE TRIGGER acad_propostas_resposta_unica BEFORE UPDATE ON acad_propostas
WHEN OLD.status <> 'aberta' OR NEW.texto IS NOT OLD.texto OR NEW.autor_id IS NOT OLD.autor_id OR NEW.item_ref IS NOT OLD.item_ref OR NEW.item_tipo IS NOT OLD.item_tipo
  OR NEW.criada_em IS NOT OLD.criada_em OR NEW.status = 'aberta'
BEGIN SELECT RAISE(ABORT, 'Proposta registrada é imutável; a resposta é registrada uma única vez'); END;
CREATE TRIGGER acad_propostas_sem_exclusao BEFORE DELETE ON acad_propostas BEGIN SELECT RAISE(ABORT, 'Proposta não pode ser excluída'); END;
