@echo off
rem Plataforma Mundial - base PRIVADA (producao/homologacao). Sem dados de demonstracao.
rem Na primeira execucao, a janela mostra o TOKEN DE IMPLANTACAO (tambem em plataforma\dados\TOKEN_IMPLANTACAO.txt).
rem Faca backup integral regularmente e guarde a chave (plataforma\dados\chaves\backup.key) em local separado.
chcp 65001 >nul
cd /d "%~dp0plataforma"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao encontrado. Instale a versao LTS em https://nodejs.org e execute novamente.
  pause
  exit /b 1
)
echo Iniciando a Plataforma Mundial (base privada) em http://localhost:8090 ...
start "" /min cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:8090"
node --no-warnings servidor.js --porta 8090
pause
