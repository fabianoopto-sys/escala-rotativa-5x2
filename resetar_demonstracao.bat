@echo off
rem Plataforma Mundial - reinicia a DEMONSTRACAO (apaga somente plataforma\dados\demonstracao.db, marcada como demonstracao).
rem A base de producao (plataforma.db) nunca e tocada: o servidor recusa o reset de qualquer outro arquivo.
chcp 65001 >nul
cd /d "%~dp0plataforma"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao encontrado. Instale a versao LTS em https://nodejs.org e execute novamente.
  pause
  exit /b 1
)
echo Reiniciando a demonstracao com dados ficticios novos em http://localhost:8080 ...
echo Usuarios de demonstracao: admin / demo-admin-2026   gerente1 / demo-gerente-2026   avaliador / demo-avaliador-2026   carla / demo-func-2026
start "" /min cmd /c "timeout /t 4 /nobreak >nul & start http://localhost:8080"
node --no-warnings servidor.js --demo --resetar-demo --porta 8080
pause
