-- Academia 2.3 — separa "importada por pacote" de "revisada por pessoa" (achado S1 da 2.2).
-- Antes: aplicar um pacote preenchia revisao_humana_em, como se a importação fosse uma revisão humana.
-- Agora:
--   importada_em         = última atualização vinda de um pacote (protege contra o banco preliminar do código, como antes);
--   revisao_humana_em/por = registro explícito de uma PESSOA (edição na plataforma ou "registrar revisão").
-- Uma questão cuja última importação é posterior à última revisão humana não pode ser aprovada.
-- Somente acrescenta colunas; o único dado ajustado é a data herdada de importações (ver abaixo).
ALTER TABLE questoes ADD COLUMN importada_em TEXT;
ALTER TABLE questoes ADD COLUMN revisao_humana_por TEXT;

-- Dado herdado: quando revisao_humana_em coincide com a data de uma versão criada por lote de importação (lote_id preenchido)
-- e não há versão posterior feita por pessoa sem lote, a data veio do pacote: passa para importada_em.
UPDATE questoes SET importada_em = revisao_humana_em, revisao_humana_em = NULL
WHERE revisao_humana_em IS NOT NULL
  AND EXISTS (SELECT 1 FROM questao_versoes v WHERE v.questao_id = questoes.id AND v.lote_id IS NOT NULL AND v.quando = questoes.revisao_humana_em)
  AND NOT EXISTS (SELECT 1 FROM questao_versoes v WHERE v.questao_id = questoes.id AND v.lote_id IS NULL AND v.usuario_id IS NOT NULL AND v.quando >= questoes.revisao_humana_em);
