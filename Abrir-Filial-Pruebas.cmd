@echo off
setlocal
cd /d "%~dp0"
if not exist ".env.pruebas" (
  echo Falta el archivo .env.pruebas
  pause
  exit /b 1
)
set "NEXT_PUBLIC_SUPABASE_URL="
set "NEXT_PUBLIC_SUPABASE_ANON_KEY="
for /f "usebackq tokens=1,* delims==" %%A in (".env.pruebas") do (
  if "%%A"=="NEXT_PUBLIC_SUPABASE_URL" set "NEXT_PUBLIC_SUPABASE_URL=%%B"
  if "%%A"=="NEXT_PUBLIC_SUPABASE_ANON_KEY" set "NEXT_PUBLIC_SUPABASE_ANON_KEY=%%B"
)
if not "%NEXT_PUBLIC_SUPABASE_URL%"=="https://rdpmaxvrgdteymiceuzk.supabase.co" goto incompleto
if not defined NEXT_PUBLIC_SUPABASE_ANON_KEY goto incompleto
echo Buscando el portal de pruebas de la filial...
node scripts\abrir-pruebas.cjs
if errorlevel 1 pause
exit /b
:incompleto
echo Revisar URL y clave publica del proyecto de pruebas.
pause
exit /b 1
