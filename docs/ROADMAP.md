# ROADMAP

## Agora (homologação)

1. Fabiano testa a BETA 2.36 da escala → aprovação explícita → merge em `main` (publicação).
2. Fabiano testa a plataforma em modo demonstração (`iniciar_plataforma.bat`).
3. Resolver `PENDENCIAS.md` itens 1–7.

## Mundial Evolution — próximos passos

- Validar pesos, metas, faixas e pontuação (hoje provisórios, versão 0) e concluir o Marco Zero.
- Histórico de lotação (transferências com data) e data de desligamento no cadastro.
- Regras automáticas para "cobertura técnica" e "toda a equipe concluiu módulo obrigatório".
- Competências técnicas por segmento (ótica, joias, relógios, casa/decoração) para ativar as medalhas de especialista.
- Evolução mensal do IEM em gráfico (exige fechamentos mensais registrados).
- Painel coletivo em modo quiosque dedicado (usuário de exibição) para monitores das lojas.

## Próximos incrementos

- **Base real**: criar a base de produção (sem `--demo`), usuário admin real, importar funcionários do backup da escala e o relatório de férias.
- **Conteúdo**: revisão e aprovação das 100 questões; novas questões para os demais segmentos (ótica, lentes, relógios, joias etc.) com a equipe técnica.
- **Integração escala ↔ plataforma**: férias e ausências aprovadas na plataforma exportadas para a escala (arquivo), mantendo a escala independente.
- **Rede local**: HTTPS e acesso pelos tablets da loja.
- **Easydots/ERP Five**: implementar adaptadores reais quando houver documentação oficial.
- **WhatsApp**: API oficial após credenciais, modelos aprovados e autorização.
- **Testes manuais**: iPhone/Safari, Samsung A9, impressão do certificado.

## Fora do escopo (sem autorização)

Push/merge/deploy; serviços pagos; APIs de IA; envio real de mensagens; mudanças administrativas no Windows.
