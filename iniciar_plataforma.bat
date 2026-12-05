@echo off
rem Plataforma Mundial - BETA local (demonstracao com dados ficticios).
rem Requer Node.js 22.5 ou superior (https://nodejs.org). Nao altera o Windows nem instala nada.
chcp 65001 >nul
cd /d "%~dp0plataforma"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao encontrado. Instale a versao LTS em https://nodejs.org e execute novamente.
  pause
  exit /b 1
)
echo Iniciando a Plataforma Mundial (DEMONSTRACAO) em http://localhost:8080 ...
echo Usuarios de demonstracao: admin / demo-admin-2026   gerente1 / demo-gerente-2026   carla / demo-func-2026
echo Para encerrar, feche esta janela.
start "" /min cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:8080"
node --no-warnings servidor.js --demo --porta 8080
pause
