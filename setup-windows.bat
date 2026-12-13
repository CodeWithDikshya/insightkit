@echo off
setlocal
cd /d "%~dp0"

echo === InsightKit setup ===

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js is not installed. Install the LTS version from https://nodejs.org then run this again.
  pause
  exit /b 1
)

if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo Created .env from .env.example
)

echo.
echo Installing packages (this can take a few minutes)...
call npm install
if errorlevel 1 (
  echo npm install failed. Copy the error above and send it for help.
  pause
  exit /b 1
)

echo.
where psql >nul 2>&1
if errorlevel 1 (
  echo PostgreSQL command line tools were not found.
  echo Install PostgreSQL 16 from https://www.postgresql.org/download/windows/
  echo then run the database steps in the README ^(create user insightkit, database insightkit, load db\schema.sql^).
) else (
  echo PostgreSQL found. Make sure the insightkit user and database exist, then run:
  echo   psql -U insightkit -d insightkit -h localhost -f db\schema.sql
)

echo.
echo === Setup finished ===
echo Open .env and set JWT_SECRET to a random string of at least 32 characters.
echo Then open two terminals in this folder and run:
echo   npm run dev:api
echo   npm run dev:web
echo Then open http://localhost:3000
pause
