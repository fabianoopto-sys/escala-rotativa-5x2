-- 006: histórico funcional (trajetória sem sobrescrita) e fechamento mensal persistente do IEM.
-- Eventos: admissão, transferência, função, carreira, desligamento, readmissão e correção (anula um evento anterior).
-- Afastamentos/retornos vêm da tabela de ausências; elegibilidade, de ev_elegibilidade (exibidos juntos na linha do tempo).
CREATE TABLE funcionario_historico (
  id TEXT PRIMARY KEY, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('admissao', 'transferencia', 'funcao', 'carreira', 'desligamento', 'readmissao', 'correcao')),
  vigencia TEXT NOT NULL, estabelecimento_id TEXT REFERENCES estabelecimentos(id), funcao_id TEXT REFERENCES funcoes(id),
  nivel_carreira TEXT, corrige_id TEXT REFERENCES funcionario_historico(id),
  justificativa TEXT NOT NULL, responsavel_id TEXT, registrado_em TEXT NOT NULL
);
CREATE INDEX ix_hist_func ON funcionario_historico(funcionario_id, vigencia);
CREATE TRIGGER hist_imutavel BEFORE UPDATE ON funcionario_historico BEGIN SELECT RAISE(ABORT, 'histórico funcional é imutável: registre uma correção'); END;
CREATE TRIGGER hist_sem_exclusao BEFORE DELETE ON funcionario_historico BEGIN SELECT RAISE(ABORT, 'histórico funcional é imutável: registre uma correção'); END;
ALTER TABLE funcionarios ADD COLUMN desligamento TEXT;

-- Trajetória inicial dos cadastros existentes (vigência = admissão; sem admissão, data do cadastro).
INSERT INTO funcionario_historico (id, funcionario_id, tipo, vigencia, estabelecimento_id, funcao_id, nivel_carreira, justificativa, responsavel_id, registrado_em)
SELECT lower(hex(randomblob(16))), id, 'admissao', COALESCE(admissao, substr(criado_em, 1, 10)), estabelecimento_id, funcao_id, NULLIF(nivel_carreira, ''),
  'Situação inicial migrada do cadastro', NULL, strftime('%Y-%m-%dT%H:%M:%fZ', 'now') FROM funcionarios;

-- Fechamento mensal do IEM por estabelecimento: um por loja e mês (sem duplicidade), imutável exceto a conferência administrativa.
CREATE TABLE ev_iem_mensal (
  id TEXT PRIMARY KEY, estabelecimento_id TEXT NOT NULL REFERENCES estabelecimentos(id), mes TEXT NOT NULL,
  inicio TEXT NOT NULL, fim TEXT NOT NULL, iem REAL, status TEXT NOT NULL, confiabilidade TEXT, elegiveis INTEGER NOT NULL,
  participantes INTEGER NOT NULL, avaliacoes INTEGER NOT NULL, cobertura REAL, pesos_disponiveis REAL, resultado TEXT NOT NULL,
  parametros_versao INTEGER NOT NULL, metodologia TEXT NOT NULL, origem TEXT NOT NULL CHECK (origem IN ('agendador', 'manual', 'demonstracao')),
  fechado_em TEXT NOT NULL, fechado_por TEXT, conferido_em TEXT, conferido_por TEXT, observacao TEXT,
  UNIQUE (estabelecimento_id, mes)
);
CREATE TRIGGER iem_mensal_imutavel BEFORE UPDATE ON ev_iem_mensal
WHEN OLD.conferido_em IS NOT NULL OR NEW.iem IS NOT OLD.iem OR NEW.resultado IS NOT OLD.resultado OR NEW.status IS NOT OLD.status OR NEW.mes IS NOT OLD.mes OR NEW.estabelecimento_id IS NOT OLD.estabelecimento_id
BEGIN SELECT RAISE(ABORT, 'fechamento mensal é imutável (somente a conferência pode ser registrada, uma vez)'); END;
CREATE TRIGGER iem_mensal_sem_exclusao BEFORE DELETE ON ev_iem_mensal BEGIN SELECT RAISE(ABORT, 'fechamento mensal é imutável'); END;
