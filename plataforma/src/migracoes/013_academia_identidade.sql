-- 013: identidade estável da Academia Mundial e base da importação idempotente (academia-mundial/2).
-- Só ACRESCENTA colunas, índices, tabelas e gatilhos: nenhum dado existente é alterado ou apagado aqui.
-- O preenchimento das chaves e códigos (backfill) é feito em JavaScript na inicialização (academia_identidade.garantir),
-- porque usa o mesmo algoritmo de "slug" da exportação RC1 (normalização Unicode), que o SQLite não oferece.

-- Chave estável dos itens da estrutura: escola/nivel:slug(título)/... — imutável depois de atribuída.
ALTER TABLE acad_nos ADD COLUMN chave TEXT;
CREATE UNIQUE INDEX ux_acad_nos_chave ON acad_nos(chave);
CREATE TRIGGER acad_nos_chave_imutavel BEFORE UPDATE OF chave ON acad_nos
  WHEN OLD.chave IS NOT NULL AND NEW.chave IS NOT OLD.chave
BEGIN SELECT RAISE(ABORT, 'A chave estável do item da estrutura é imutável'); END;

-- Código permanente dos materiais (MAT-AT-0001…) — imutável depois de atribuído.
ALTER TABLE conteudos ADD COLUMN codigo TEXT;
CREATE UNIQUE INDEX ux_conteudos_codigo ON conteudos(codigo);
CREATE TRIGGER conteudos_codigo_imutavel BEFORE UPDATE OF codigo ON conteudos
  WHEN OLD.codigo IS NOT NULL AND NEW.codigo IS NOT OLD.codigo
BEGIN SELECT RAISE(ABORT, 'O código do material é imutável'); END;

-- Código de questão também é imutável (já era único).
CREATE TRIGGER questoes_codigo_imutavel BEFORE UPDATE OF codigo ON questoes
  WHEN NEW.codigo IS NOT OLD.codigo
BEGIN SELECT RAISE(ABORT, 'O código da questão é imutável'); END;

-- Revisão humana: uma questão editada por pessoa (ou revisada por pacote pedagógico) nunca é sobrescrita pelo banco preliminar do código.
ALTER TABLE questoes ADD COLUMN revisao_humana_em TEXT;
UPDATE questoes SET revisao_humana_em = (SELECT MIN(v.quando) FROM questao_versoes v WHERE v.questao_id = questoes.id AND v.usuario_id IS NOT NULL)
  WHERE EXISTS (SELECT 1 FROM questao_versoes v WHERE v.questao_id = questoes.id AND v.usuario_id IS NOT NULL);

-- Rastreio de lote nas versões (null = edição comum).
ALTER TABLE acad_no_versoes ADD COLUMN lote_id TEXT;
ALTER TABLE conteudo_versoes ADD COLUMN lote_id TEXT;
ALTER TABLE questao_versoes ADD COLUMN lote_id TEXT;
CREATE TRIGGER conteudo_versoes_imutavel BEFORE UPDATE ON conteudo_versoes BEGIN SELECT RAISE(ABORT, 'Histórico de versões é imutável'); END;
CREATE TRIGGER conteudo_versoes_sem_exclusao BEFORE DELETE ON conteudo_versoes BEGIN SELECT RAISE(ABORT, 'Histórico de versões não pode ser excluído'); END;
CREATE TRIGGER questao_versoes_imutavel BEFORE UPDATE ON questao_versoes BEGIN SELECT RAISE(ABORT, 'Histórico de versões é imutável'); END;
CREATE TRIGGER questao_versoes_sem_exclusao BEFORE DELETE ON questao_versoes BEGIN SELECT RAISE(ABORT, 'Histórico de versões não pode ser excluído'); END;

-- Histórico dos vínculos estrutura ↔ material/questão: toda criação e remoção fica registrada (o vínculo removido não se perde).
CREATE TABLE acad_vinculos_historico (
  id INTEGER PRIMARY KEY AUTOINCREMENT, vinculo_id TEXT NOT NULL, no_id TEXT NOT NULL, tipo TEXT NOT NULL, ref_id TEXT NOT NULL,
  ordem INTEGER, evento TEXT NOT NULL CHECK (evento IN ('criado', 'removido', 'reordenado')), quando TEXT NOT NULL
);
CREATE INDEX ix_acad_vinc_hist ON acad_vinculos_historico(no_id, ref_id);
CREATE TRIGGER acad_materiais_hist_ins AFTER INSERT ON acad_materiais
BEGIN INSERT INTO acad_vinculos_historico (vinculo_id, no_id, tipo, ref_id, ordem, evento, quando) VALUES (NEW.id, NEW.no_id, NEW.tipo, NEW.ref_id, NEW.ordem, 'criado', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')); END;
CREATE TRIGGER acad_materiais_hist_del AFTER DELETE ON acad_materiais
BEGIN INSERT INTO acad_vinculos_historico (vinculo_id, no_id, tipo, ref_id, ordem, evento, quando) VALUES (OLD.id, OLD.no_id, OLD.tipo, OLD.ref_id, OLD.ordem, 'removido', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')); END;
CREATE TRIGGER acad_materiais_hist_ord AFTER UPDATE OF ordem ON acad_materiais WHEN NEW.ordem IS NOT OLD.ordem
BEGIN INSERT INTO acad_vinculos_historico (vinculo_id, no_id, tipo, ref_id, ordem, evento, quando) VALUES (NEW.id, NEW.no_id, NEW.tipo, NEW.ref_id, NEW.ordem, 'reordenado', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')); END;
CREATE TRIGGER acad_vinc_hist_imutavel BEFORE UPDATE ON acad_vinculos_historico BEGIN SELECT RAISE(ABORT, 'Histórico de vínculos é imutável'); END;
CREATE TRIGGER acad_vinc_hist_sem_exclusao BEFORE DELETE ON acad_vinculos_historico BEGIN SELECT RAISE(ABORT, 'Histórico de vínculos não pode ser excluído'); END;

-- Lotes de importação (academia-mundial/2) e suas reversões compensatórias.
CREATE TABLE acad_importacoes (
  id TEXT PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (tipo IN ('aplicacao', 'reversao')),
  formato TEXT NOT NULL, pacote_id TEXT, pacote_versao TEXT,
  hash_pacote TEXT NOT NULL, hash_plano TEXT NOT NULL,
  contagens TEXT NOT NULL,            -- INSERIR/ATUALIZAR/IGNORAR/CONFLITO/BLOQUEAR por tipo
  itens TEXT NOT NULL,                -- itens efetivamente aplicados: tipo, identificador, ação, id interno, versões antes/depois
  nao_aplicados TEXT NOT NULL DEFAULT '[]', -- conflitos resolvidos como "manter atual" e bloqueios excluídos do plano
  backup TEXT,                        -- nome do backup cifrado criado antes da aplicação
  usuario_id TEXT, usuario_nome TEXT, criado_em TEXT NOT NULL,
  reverte_id TEXT REFERENCES acad_importacoes(id),
  revertido_por TEXT, revertido_em TEXT
);
CREATE INDEX ix_acad_imp_hash ON acad_importacoes(hash_pacote);
CREATE TRIGGER acad_importacoes_sem_exclusao BEFORE DELETE ON acad_importacoes BEGIN SELECT RAISE(ABORT, 'Lote de importação não pode ser excluído'); END;
CREATE TRIGGER acad_importacoes_so_reversao BEFORE UPDATE ON acad_importacoes
  WHEN NEW.id <> OLD.id OR NEW.tipo <> OLD.tipo OR NEW.hash_pacote <> OLD.hash_pacote OR NEW.hash_plano <> OLD.hash_plano OR NEW.contagens <> OLD.contagens
    OR NEW.itens <> OLD.itens OR NEW.nao_aplicados <> OLD.nao_aplicados OR NEW.backup IS NOT OLD.backup OR NEW.criado_em <> OLD.criado_em
    OR OLD.revertido_em IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'Lote de importação é imutável: só pode ser marcado como revertido, uma vez'); END;

-- Liberação de portões (editorial, especialista, jurídico, institucional) por item e por conteúdo exato (hash canônico).
-- Registro humano da administração; nunca aprova o item (a aprovação continua no fluxo de status).
CREATE TABLE acad_liberacoes (
  id TEXT PRIMARY KEY,
  item_tipo TEXT NOT NULL CHECK (item_tipo IN ('no', 'material', 'questao')),
  identificador TEXT NOT NULL,         -- chave do nó ou código do material/questão
  portao TEXT NOT NULL CHECK (portao IN ('editorial', 'especialista', 'juridico', 'institucional')),
  hash_conteudo TEXT NOT NULL,         -- vale só para este conteúdo exato; outro texto exige nova liberação
  justificativa TEXT NOT NULL, liberado_por TEXT, liberado_por_id TEXT, criado_em TEXT NOT NULL,
  UNIQUE (item_tipo, identificador, portao, hash_conteudo)
);
CREATE TRIGGER acad_liberacoes_imutavel BEFORE UPDATE ON acad_liberacoes BEGIN SELECT RAISE(ABORT, 'Liberação registrada é imutável'); END;
CREATE TRIGGER acad_liberacoes_sem_exclusao BEFORE DELETE ON acad_liberacoes BEGIN SELECT RAISE(ABORT, 'Liberação registrada não pode ser excluída'); END;
