-- 002: férias, ausências, feriados, períodos críticos, acompanhamento inicial e competências.
CREATE TABLE periodos_aquisitivos (
  id TEXT PRIMARY KEY,
  funcionario_id TEXT NOT NULL REFERENCES funcionarios(id),
  inicio TEXT NOT NULL, fim TEXT NOT NULL,
  faltas_injustificadas INTEGER NOT NULL DEFAULT 0,
  dias_direito_manual INTEGER,           -- preenchido quando o escritório contábil informar outro saldo
  origem TEXT NOT NULL DEFAULT 'calculado',
  observacao TEXT,
  UNIQUE(funcionario_id, inicio)
);
CREATE TABLE ferias (
  id TEXT PRIMARY KEY,
  funcionario_id TEXT NOT NULL REFERENCES funcionarios(id),
  periodo_id TEXT NOT NULL REFERENCES periodos_aquisitivos(id),
  inicio TEXT NOT NULL, dias INTEGER NOT NULL CHECK (dias > 0),
  abono_dias INTEGER NOT NULL DEFAULT 0,
  concordancia_fracionamento INTEGER NOT NULL DEFAULT 0,
  aviso_em TEXT, pagamento_em TEXT,
  status TEXT NOT NULL DEFAULT 'programada' CHECK (status IN ('programada', 'aprovada', 'gozada', 'cancelada')),
  revisao_administrativa INTEGER NOT NULL DEFAULT 0,
  observacao TEXT,
  criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL
);
CREATE INDEX ix_ferias_func ON ferias(funcionario_id);
CREATE TABLE ausencias (
  id TEXT PRIMARY KEY,
  funcionario_id TEXT NOT NULL REFERENCES funcionarios(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('licenca', 'afastamento', 'dispensa', 'banco_horas', 'treinamento', 'atestado', 'outra')),
  inicio TEXT NOT NULL, fim TEXT NOT NULL, observacao TEXT,
  criado_em TEXT NOT NULL, CHECK (inicio <= fim)
);
CREATE TABLE feriados (
  id TEXT PRIMARY KEY, data TEXT NOT NULL, nome TEXT NOT NULL,
  estabelecimento_id TEXT REFERENCES estabelecimentos(id)
);
CREATE TABLE periodos_criticos (
  id TEXT PRIMARY KEY, estabelecimento_id TEXT REFERENCES estabelecimentos(id),
  nome TEXT NOT NULL, inicio TEXT NOT NULL, fim TEXT NOT NULL,
  nivel TEXT NOT NULL DEFAULT 'alto' CHECK (nivel IN ('medio', 'alto')), ativo INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE acompanhamentos (
  id TEXT PRIMARY KEY, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id),
  marco_dias INTEGER NOT NULL, previsto_em TEXT NOT NULL, realizado_em TEXT,
  responsavel_id TEXT, observacao TEXT,
  status TEXT NOT NULL DEFAULT 'previsto' CHECK (status IN ('previsto', 'realizado', 'dispensado')),
  UNIQUE(funcionario_id, marco_dias)
);

CREATE TABLE segmentos (
  id TEXT PRIMARY KEY, empresa_id TEXT NOT NULL REFERENCES empresas(id), nome TEXT NOT NULL,
  ativo INTEGER NOT NULL DEFAULT 1, estabelecimentos TEXT NOT NULL DEFAULT '[]', UNIQUE(empresa_id, nome)
);
CREATE TABLE competencias (
  id TEXT PRIMARY KEY, segmento_id TEXT NOT NULL REFERENCES segmentos(id),
  pai_id TEXT REFERENCES competencias(id), nome TEXT NOT NULL, descricao TEXT,
  critica INTEGER NOT NULL DEFAULT 0, ativo INTEGER NOT NULL DEFAULT 1
);
-- Modelo por função (e, opcionalmente, por estabelecimento).
CREATE TABLE requisitos (
  id TEXT PRIMARY KEY, funcao_id TEXT NOT NULL REFERENCES funcoes(id),
  estabelecimento_id TEXT REFERENCES estabelecimentos(id),
  competencia_id TEXT NOT NULL REFERENCES competencias(id),
  classificacao TEXT NOT NULL CHECK (classificacao IN ('nao_aplicavel', 'essencial', 'operacional', 'especialista')),
  meta INTEGER CHECK (meta BETWEEN 1 AND 5),
  UNIQUE(funcao_id, estabelecimento_id, competencia_id)
);
-- Personalização individual (sobrepõe o modelo da função).
CREATE TABLE requisitos_individuais (
  funcionario_id TEXT NOT NULL REFERENCES funcionarios(id), competencia_id TEXT NOT NULL REFERENCES competencias(id),
  classificacao TEXT NOT NULL CHECK (classificacao IN ('nao_aplicavel', 'essencial', 'operacional', 'especialista')),
  meta INTEGER CHECK (meta BETWEEN 1 AND 5), PRIMARY KEY (funcionario_id, competencia_id)
);
-- Nível demonstrado: 1 Em formação • 2 Básico • 3 Independente • 4 Avançado • 5 Referência.
-- 'nao_avaliado' e 'nao_se_aplica' não viram zero.
CREATE TABLE niveis_demonstrados (
  id TEXT PRIMARY KEY, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id),
  competencia_id TEXT NOT NULL REFERENCES competencias(id),
  estado TEXT NOT NULL CHECK (estado IN ('avaliado', 'nao_avaliado', 'nao_se_aplica')),
  nivel INTEGER CHECK (nivel BETWEEN 1 AND 5),
  autonomo INTEGER NOT NULL DEFAULT 0,
  fonte TEXT NOT NULL CHECK (fonte IN ('gerencia', 'pratica', 'prova', 'importacao')),
  avaliador_id TEXT, evidencia TEXT, registrado_em TEXT NOT NULL,
  CHECK ((estado = 'avaliado' AND nivel IS NOT NULL) OR (estado <> 'avaliado' AND nivel IS NULL))
);
CREATE INDEX ix_niv_func ON niveis_demonstrados(funcionario_id, competencia_id);
