-- 008 (BETA 0.5): integração de leitura com a Escala 5×2, horários de almoço configuráveis, Agenda Inteligente Mundial
-- e formatos de treinamento com duração parametrizável (microtreinamento 5 min … formação externa).

-- Importações controladas da escala (somente leitura do backup JSON; o app oficial não é alterado).
CREATE TABLE escala_importacoes (
  id TEXT PRIMARY KEY, estabelecimento_id TEXT NOT NULL REFERENCES estabelecimentos(id),
  origem TEXT NOT NULL, versao_escala TEXT, hash TEXT NOT NULL, periodo_inicio TEXT, periodo_fim TEXT,
  resumo TEXT NOT NULL, importado_por TEXT, importado_em TEXT NOT NULL
);
CREATE INDEX ix_esc_imp ON escala_importacoes(estabelecimento_id, importado_em);
-- Um registro por funcionário e dia (substituído a cada sincronização do mesmo período; origem sempre rastreável).
CREATE TABLE escala_dias (
  funcionario_id TEXT NOT NULL REFERENCES funcionarios(id), estabelecimento_id TEXT NOT NULL REFERENCES estabelecimentos(id), data TEXT NOT NULL,
  situacao TEXT NOT NULL CHECK (situacao IN ('trabalho', 'folga', 'feriado', 'ferias', 'ausencia', 'revisar')),
  codigo TEXT, entrada TEXT, saida TEXT, intervalo_min INTEGER, equipe TEXT, almoco_inicio TEXT, almoco_fim TEXT,
  ocorrencia TEXT, importacao_id TEXT NOT NULL REFERENCES escala_importacoes(id),
  PRIMARY KEY (funcionario_id, data)
);
CREATE INDEX ix_esc_dia_est ON escala_dias(estabelecimento_id, data);

-- Horários de almoço configuráveis (do mais específico ao mais geral; vigência; calendário especial). Valores reais: validação administrativa.
CREATE TABLE horarios_almoco (
  id TEXT PRIMARY KEY, estabelecimento_id TEXT REFERENCES estabelecimentos(id), equipe TEXT CHECK (equipe IN ('1', '2')),
  dia_semana INTEGER CHECK (dia_semana BETWEEN 0 AND 6), funcionario_id TEXT REFERENCES funcionarios(id), data_especial TEXT,
  inicio TEXT NOT NULL, fim TEXT NOT NULL, vigencia_inicio TEXT NOT NULL, vigencia_fim TEXT,
  provisorio INTEGER NOT NULL DEFAULT 1, observacao TEXT, criado_por TEXT, criado_em TEXT NOT NULL
);

-- Treinamentos: reconstrução para incluir o formato (duração parametrizável) e a confirmação humana de disponibilidade.
CREATE TABLE _tp_copia AS SELECT * FROM treinamento_participantes;
CREATE TABLE _tp_copia_t AS SELECT * FROM treinamentos;
DROP TRIGGER trein_realizado_imutavel;
DROP TRIGGER trein_sem_exclusao;
DROP TABLE treinamento_participantes;
DROP TABLE treinamentos;
CREATE TABLE treinamentos (
  id TEXT PRIMARY KEY, estabelecimento_id TEXT REFERENCES estabelecimentos(id), competencia_id TEXT REFERENCES competencias(id),
  titulo TEXT NOT NULL, modalidade TEXT NOT NULL CHECK (modalidade IN ('individual', 'dupla', 'coletivo', 'entre_lojas')),
  formato TEXT NOT NULL DEFAULT 'individual' CHECK (formato IN ('microtreinamento', 'revisao', 'individual', 'dupla', 'coletivo', 'especializacao', 'formacao_externa')),
  prioridade TEXT NOT NULL DEFAULT 'moderada' CHECK (prioridade IN ('critica', 'moderada', 'pequena')),
  mentor_id TEXT REFERENCES funcionarios(id), conteudo_id TEXT REFERENCES conteudos(id),
  duracao_min INTEGER NOT NULL CHECK (duracao_min BETWEEN 5 AND 960), justificativa_duracao TEXT,
  inicio TEXT NOT NULL, fim TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'programado' CHECK (status IN ('programado', 'realizado', 'cancelado')),
  disponibilidade TEXT, confirmacao TEXT NOT NULL DEFAULT 'pendente' CHECK (confirmacao IN ('confirmada', 'pendente', 'aguardando_aprovacao')),
  confirmado_por TEXT, confirmado_em TEXT, impacto TEXT, impacto_aprovado_por TEXT, impacto_justificativa TEXT,
  evidencia TEXT, observacao TEXT, reavaliar_em TEXT,
  criado_por TEXT NOT NULL, criado_em TEXT NOT NULL, registrado_por TEXT, registrado_em TEXT, motivo_cancelamento TEXT
);
INSERT INTO treinamentos (id, estabelecimento_id, competencia_id, titulo, modalidade, formato, prioridade, mentor_id, conteudo_id, duracao_min, inicio, fim, status,
  confirmacao, evidencia, observacao, reavaliar_em, criado_por, criado_em, registrado_por, registrado_em, motivo_cancelamento)
SELECT id, estabelecimento_id, competencia_id, titulo, modalidade, CASE modalidade WHEN 'entre_lojas' THEN 'coletivo' ELSE modalidade END, prioridade, mentor_id, conteudo_id, duracao_min, inicio, fim, status,
  CASE status WHEN 'programado' THEN 'pendente' ELSE 'confirmada' END, evidencia, observacao, reavaliar_em, criado_por, criado_em, registrado_por, registrado_em, motivo_cancelamento FROM _tp_copia_t;
CREATE INDEX ix_trein_est ON treinamentos(estabelecimento_id, inicio);
CREATE TABLE treinamento_participantes (
  treinamento_id TEXT NOT NULL REFERENCES treinamentos(id), funcionario_id TEXT NOT NULL REFERENCES funcionarios(id),
  agendamento_id TEXT REFERENCES agendamentos(id), reavaliacao_id TEXT REFERENCES agendamentos(id),
  presenca TEXT NOT NULL DEFAULT 'pendente' CHECK (presenca IN ('pendente', 'presente', 'ausente')),
  nivel_antes INTEGER, PRIMARY KEY (treinamento_id, funcionario_id)
);
INSERT INTO treinamento_participantes SELECT treinamento_id, funcionario_id, agendamento_id, reavaliacao_id, presenca, nivel_antes FROM _tp_copia;
DROP TABLE _tp_copia;
DROP TABLE _tp_copia_t;
-- Registro realizado ou cancelado é definitivo; enquanto programado, pode ser confirmado ou reagendado (com histórico).
CREATE TRIGGER trein_realizado_imutavel BEFORE UPDATE ON treinamentos WHEN OLD.status <> 'programado'
BEGIN SELECT RAISE(ABORT, 'treinamento já registrado ou cancelado não pode ser alterado'); END;
CREATE TRIGGER trein_sem_exclusao BEFORE DELETE ON treinamentos BEGIN SELECT RAISE(ABORT, 'treinamentos não são excluídos; use cancelamento'); END;

-- Agenda Inteligente Mundial: mentorias, avaliações, reavaliações, feedbacks e atividades de integração
-- (treinamentos ficam na tabela própria e aparecem na mesma agenda).
CREATE TABLE agenda_atividades (
  id TEXT PRIMARY KEY, estabelecimento_id TEXT REFERENCES estabelecimentos(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('mentoria', 'avaliacao', 'reavaliacao', 'feedback', 'integracao')),
  titulo TEXT NOT NULL, responsavel_id TEXT REFERENCES funcionarios(id), inicio TEXT NOT NULL, fim TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'proposta' CHECK (status IN ('proposta', 'aguardando_aprovacao', 'confirmada', 'realizada', 'cancelada')),
  disponibilidade TEXT, impacto TEXT, impacto_aprovado_por TEXT, impacto_justificativa TEXT,
  observacao TEXT, motivo_cancelamento TEXT, confirmado_por TEXT, confirmado_em TEXT,
  criado_por TEXT NOT NULL, criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL
);
CREATE INDEX ix_agenda_ini ON agenda_atividades(inicio);
CREATE TABLE agenda_participantes (
  atividade_id TEXT NOT NULL REFERENCES agenda_atividades(id), funcionario_id TEXT NOT NULL REFERENCES funcionarios(id),
  PRIMARY KEY (atividade_id, funcionario_id)
);
CREATE TRIGGER agenda_final_imutavel BEFORE UPDATE ON agenda_atividades WHEN OLD.status IN ('realizada', 'cancelada')
BEGIN SELECT RAISE(ABORT, 'atividade realizada ou cancelada não pode ser alterada'); END;
CREATE TRIGGER agenda_sem_exclusao BEFORE DELETE ON agenda_atividades BEGIN SELECT RAISE(ABORT, 'atividades não são excluídas; use cancelamento'); END;
-- Histórico de alterações de horário (reagendamentos), de treinamentos e atividades.
CREATE TABLE agenda_alteracoes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, origem TEXT NOT NULL CHECK (origem IN ('treinamento', 'atividade')), ref_id TEXT NOT NULL,
  de_inicio TEXT NOT NULL, para_inicio TEXT NOT NULL, motivo TEXT NOT NULL, usuario_id TEXT, quando TEXT NOT NULL
);
CREATE TRIGGER agenda_alt_imutavel BEFORE UPDATE ON agenda_alteracoes BEGIN SELECT RAISE(ABORT, 'histórico imutável'); END;
