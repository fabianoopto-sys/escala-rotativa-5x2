# ROADMAP

## Agora (homologação)

1. Fabiano testa a BETA 2.36 da escala → aprovação explícita → merge em `main` (publicação).
2. Fabiano testa a plataforma em modo demonstração (`iniciar_plataforma.bat`).
3. Resolver `PENDENCIAS.md` itens 1–7.
4. Homologar a BETA 0.8 (jornada padrão, matriz pedagógica, curso de atendimento em rascunho, backup/restauração, implantação; e a Metodologia de Autoconhecimento da 0.7) com `docs/ROTEIRO_HOMOLOGACAO.md` (inclui os testes físicos em iPhone/iPad/Galaxy Tab e impressão).

## Mundial Evolution — próximos passos

- Validar pesos, metas, faixas e pontuação (hoje provisórios, versão 0) e concluir o Marco Zero.
- Regras automáticas para "cobertura técnica" e "toda a equipe concluiu módulo obrigatório".
- Competências técnicas por segmento (ótica, joias, relógios, casa/decoração) para ativar as medalhas de especialista.
- Após a homologação do Marco Zero: aposentar os meses simulados da demonstração e acompanhar só fechamentos reais.
- Linha do tempo também para afastamentos com data de retorno prevista e para mudanças de jornada.
- Painel coletivo em modo quiosque dedicado (usuário de exibição) para monitores das lojas (a BETA 0.4 já tem tela cheia e atualização a cada 5 min).
- Central de treinamentos: indicadores de efetividade por competência após reavaliações reais (lembretes simulados e agenda visual entregues na BETA 0.5).

## Próximos incrementos

- **Base real**: criar a base de produção (sem `--demo`), usuário admin real, importar funcionários do backup da escala e o relatório de férias.
- **Academia**: escrever o conteúdo das 9 escolas a partir dos modelos, revisar o mapeamento provisório dos módulos e aprovar (somente o administrador).
- **Conteúdo**: revisão e aprovação das 100 questões; novas questões para os demais segmentos (ótica, lentes, relógios, joias etc.) com a equipe técnica.
- **Integração escala ↔ plataforma**: a leitura da escala (backup JSON) foi entregue na BETA 0.5 e a sincronização semiautomática por pasta na 0.6 (falta definir a pasta e a rotina de exportação); falta exportar férias e ausências aprovadas na plataforma para a escala (arquivo), mantendo a escala independente.
- **Rede local**: HTTPS e acesso pelos tablets da loja.
- **Easydots/ERP Five**: implementar adaptadores reais quando houver documentação oficial.
- **WhatsApp**: API oficial após credenciais, modelos aprovados e autorização.
- **Testes manuais**: iPhone/Safari, Samsung A9, impressão do certificado.
- **Hospedagem** (sugestão de 14/12/2026, aguarda decisão): VPS com Linux para a plataforma, Cloudflare gratuita como porta de entrada (endereço fixo e HTTPS) e cópia de segurança diária do banco. A Escala continua no GitHub Pages: os dados dela ficam presos ao endereço do site.
- **App instalável (PWA)** (sugestão de 14/12/2026): ícone na tela inicial e tela cheia para a Escala e a Academia; a Escala passa a funcionar sem internet. Sem lojas de aplicativos.

## Autoconhecimento — próximos passos

- Calibrar pesos e limites após o Marco Zero real; definir o acesso de avaliadores ao espelho.
- Revisão pedagógica do instrumento e da unidade preliminar; a versão aprovada passa a ser exigida antes da prova diagnóstica.
- Filtros por curso e período do espelho com mais testes automatizados.

## Fora do escopo (sem autorização)

Push/merge/deploy; serviços pagos; APIs de IA; envio real de mensagens; mudanças administrativas no Windows.
