@echo off
rem Plataforma Mundial - AMBIENTE DE TESTES DA ACADEMIA (homologacao pedagogica, dados ficticios).
rem Base, pasta de dados (plataforma\dados\academia_testes), backups e porta (8095) exclusivos.
rem Nao usa nem altera a demonstracao (8080) nem a producao (8090). Requer Node.js 22.5 ou superior.
rem Nao altera o Windows nem instala nada. As senhas de teste ficam em plataforma\dados\academia_testes\ACESSO_INICIAL.txt.
chcp 65001 >nul
cd /d "%~dp0plataforma"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao encontrado. Instale a versao LTS em https://nodejs.org e execute novamente.
  pause
  exit /b 1
)
echo Iniciando o AMBIENTE DE TESTES DA ACADEMIA em http://localhost:8095 ...
echo Usuarios e senhas de teste: plataforma\dados\academia_testes\ACESSO_INICIAL.txt
echo Para encerrar, feche esta janela.
start "" /min cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:8095"
node --no-warnings servidor.js --academia-testes --porta 8095
pause
