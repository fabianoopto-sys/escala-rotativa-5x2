"""Gera o arquivo BETA isolado a partir do index.html oficial. Uso: python3 -I build_beta.py <index.html> <saida.html>"""
import sys,re
src,dst=sys.argv[1],sys.argv[2]
s=open(src,encoding='utf-8').read()
def rep(a,b,count=1):
    global s
    n=s.count(a); assert n==count,(n,a[:80]); s=s.replace(a,b)
rep("localStorage.getItem('mundial_escalas_v2')","localStorage.getItem('escala_5x2_BETA_2_30')")
rep("const STORAGE_KEY='mundial_escalas_v2';","const STORAGE_KEY='escala_5x2_BETA_2_30'; // BETA: chave separada da versão oficial (mundial_escalas_v2)")
rep("const DB_NAME='escala_rotativa_dados_local_2_8';","const DB_NAME='escala_rotativa_BETA_2_30'; // BETA: banco separado da versão oficial")
rep("indexedDB.open('escala_rotativa_handles_v1',1)","indexedDB.open('escala_rotativa_BETA_handles_2_30',1)")
s=s.replace("'Escala_Rotativa_Dados_backup.json'","'BETA_Escala_Rotativa_Dados_backup.json'")
s=s.replace("suggestedName:'Escala_Rotativa_Dados.json'","suggestedName:'BETA_Escala_Rotativa_Dados.json'")
rep("'Escala_Rotativa_Dados_backup_antes_de_limpar_'","'BETA_Escala_Rotativa_Dados_backup_antes_de_limpar_'")
s=re.sub(r"<title>Gestão de Escalas 5×2 • Versão ([\d.]+)</title>",r"<title>BETA • Gestão de Escalas 5×2 • \1</title>",s)
s=re.sub(r'<meta name="version" content="([\d.]+)">',r'<meta name="version" content="\1-beta">',s)
s=re.sub(r'<span class="pill">versão ([\d.]+) • ',r'<span class="pill">versão \1 BETA • ',s)
rep("</style></head><body>",""".beta-ribbon{position:sticky;top:0;z-index:1500;display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;justify-content:center;background:repeating-linear-gradient(45deg,#f59e0b,#f59e0b 14px,#fbbf24 14px,#fbbf24 28px);color:#2b1700;font-weight:800;font-size:13px;padding:8px 12px;text-align:center;box-shadow:0 2px 10px #0006}
.beta-ribbon span{background:#fff7e0;border-radius:8px;padding:5px 10px}
.beta-ribbon button{background:#2b1700;color:#fff;min-height:36px;padding:6px 12px;font-size:12px}
@media(max-width:600px){.beta-ribbon{position:static;font-size:11.5px}.beta-ribbon button{flex:1 1 45%;font-size:11px}}
@media print{.beta-ribbon{display:none!important}}
</style></head><body><div class="beta-ribbon no-print" role="note"><span>🧪 VERSÃO BETA DE TESTE — dados separados da versão oficial. Nada aqui altera a escala em uso.</span><button type="button" id="betaDemo">Carregar equipe fictícia</button><button type="button" id="betaImportReal">Testar com cópia do meu backup</button></div>""")
demo = r'''
// ===== BETA: dados fictícios e importação de cópia do backup real =====
$('betaImportReal').onclick=()=>{alert('Escolha o backup JSON baixado da versão oficial. Ele será COPIADO para a área de teste; a versão oficial não é alterada.');$('dataFileInput').click()};
$('betaDemo').onclick=async()=>{
 if((state.employees.length||Object.keys(state.weeks||{}).length)&&!confirm('Substituir os dados de TESTE atuais pela equipe fictícia? (A versão oficial não é afetada.)'))return;
 const mk=(i,name,role)=>({id:'demo'+i,name,store:STORE,role,hours:40,days:5,in:'08:00',out:'18:00',break:120});
 const emps=[mk(1,'Ana Paula (teste)','Gerente'),mk(2,'Bruno (teste)','Gerente'),mk(3,'Carla (teste)','Caixa'),mk(4,'Diego (teste)','Caixa'),mk(5,'Eva (teste)','Vendedor'),mk(6,'Fábio (teste)','Vendedor'),mk(7,'Gil (teste)','Vendedor')];
 state={employees:emps,roles:['Gerente','Caixa','Vendedor'].map(name=>({name,group:'individual'})),configs:{[STORE]:{open:[true,true,true,true,true,true,false],minimum:{Gerente:1,Caixa:1,Vendedor:1},maxOff:0,block:true}},weeks:{},
  specialDays:{'2026-12-24':'Véspera de Natal (teste)','2026-12-26':'Balanço (teste)'},specialModes:{'2026-12-24':'all','2026-12-26':'none'},localHolidays:{}};
 migrateOneStore();rebuildUI();
 if(!await savePersistent({offerPicker:false}))return alert('Não foi possível gravar os dados de teste neste navegador.');
 $('periodStart').value='01/12/2026';$('rangeEnd').value='31/01/2027';periodDates();showTab('scale');
 $('periodNotice').innerHTML='<div class="ok"><strong>Equipe fictícia carregada (7 pessoas, 40 h, 8h–18h com 2 h).</strong> Período 01/12/2026 a 31/01/2027 já preenchido: clique em “Gerar e salvar período”. 24/12 está marcado como TODOS TRABALHAM e 26/12 como NINGUÉM TRABALHA.</div>';
};
'''
rep("\n// Data informada exclusivamente pelo usuário;", demo+"\n// Data informada exclusivamente pelo usuário;")
assert not re.search(r"getItem\('mundial_escalas_v2'\)|STORAGE_KEY='mundial",s)
open(dst,'w',encoding='utf-8').write(s);print('beta gerada:',dst)
