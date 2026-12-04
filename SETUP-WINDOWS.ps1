$ErrorActionPreference = 'Stop'
Write-Host "Gather Community Forum - Windows setup" -ForegroundColor Green
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js is not installed. Install Node.js 20 LTS or newer, then reopen VS Code." }
$nodeMajor = [int]((node -v).TrimStart('v').Split('.')[0])
if ($nodeMajor -lt 20) { throw "Please install Node.js 20 LTS or newer. Current version: $(node -v)" }
Write-Host "Installing root tools..." -ForegroundColor Cyan
npm install
if (-not (Test-Path "backend/.env")) { Copy-Item "backend/.env.example" "backend/.env" }
Write-Host "Installing backend dependencies..." -ForegroundColor Cyan
npm install --prefix backend
Write-Host "Creating SQLite database..." -ForegroundColor Cyan
npm run db:push --prefix backend
Write-Host "Adding demo account, categories and chat channels..." -ForegroundColor Cyan
npm run db:seed --prefix backend
Write-Host "Installing frontend dependencies..." -ForegroundColor Cyan
npm install --prefix frontend
Write-Host "Setup complete. Start the project with: npm run dev" -ForegroundColor Green
