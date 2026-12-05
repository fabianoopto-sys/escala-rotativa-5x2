-- 007: Central de treinamentos. Fluxo: necessidade → sugestão → programação → execução → registro → reavaliação → resultado.
-- Nada é concluído automaticamente: a realização exige registro humano (presença por participante e evidência).
CREATE TABLE treinamentos (
  id TEXT PRIMARY KEY, estabelecimento_id TEXT REFERENCES estabelecimentos(id), competencia_id TEXT REFERENCES competencias(id),
  titulo TEXT NOT NULL, modalidade TEXT NOT NULL CHECK (modalidade IN ('individual', 'dupla', 'coletivo', 'entre_lojas')),
  prioridade TEXT NOT NULL DEFAULT 'moderada' CHECK (prioridade IN ('critica', 'moderada', 'pequena')),
  mentor_id TEXT REFERENCES funcionarios(id), conteudo_id TEXT REFERENCES conteudos(id),
  duracao_min INTEGER NOT NULL CHECK (duracao_min BETWEEN 15 AND 240), inicio TEXT NOT NULL, fim TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'programado' CHECK (status IN ('programado', 'realizado', 'cancelado')),
  evidencia TEXT, observacao TEXT, reavaliar_em TEXT,
  criado_por TEXT NOT NULL, criado_em TEXT NOT NULL, registrado_por TEXT, registrado_em TEXT, motivo_cancelamento TEXT
);
CREATE INDEX ix_trein_est ON treinamentos(estabelecimento_id, inicio);
CREATE TABLE treinamento_participantes (
  treinamento_id TEXT NOT NULL REFERENCES treinamentos(id), funcionario_id TEXT NOT NULL REFERENCES funcionarios(id),
  agendamento_id TEXT REFERENCES agendamentos(id), reavaliacao_id TEXT REFERENCES agendamentos(id),
  presenca TEXT NOT NULL DEFAULT 'pendente' CHECK (presenca IN ('pendente', 'presente', 'ausente')),
  nivel_antes INTEGER, PRIMARY KEY (treinamento_id, funcionario_id)
);
-- Registro realizado é definitivo (correções por novo treinamento ou observação administrativa no log).
CREATE TRIGGER trein_realizado_imutavel BEFORE UPDATE ON treinamentos WHEN OLD.status <> 'programado'
BEGIN SELECT RAISE(ABORT, 'treinamento já registrado ou cancelado não pode ser alterado'); END;
CREATE TRIGGER trein_sem_exclusao BEFORE DELETE ON treinamentos BEGIN SELECT RAISE(ABORT, 'treinamentos não são excluídos; use cancelamento'); END;
