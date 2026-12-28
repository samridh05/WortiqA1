$ErrorActionPreference = "Continue"
$root = Resolve-Path "."
$reportDir = Join-Path $root "reports"
if (!(Test-Path $reportDir)) { New-Item -ItemType Directory -Path $reportDir | Out-Null }
$timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$reportPath = Join-Path $reportDir "debug-report-$timestamp.txt"

$report = @()
$report += "============================================================"
$report += " MOVIE RECOMMENDATION APP - DEBUG REPORT"
$report += " Generated: $(Get-Date)"
$report += " Root: $root"
$report += "============================================================"
$report += ""

# --- Backend: Maven test ---
$report += "------------------------------------------------------------"
$report += " BACKEND (Maven)"
$report += "------------------------------------------------------------"
$javaHome = "C:\Program Files\Amazon Corretto\jdk17.0.19_10"
if (Test-Path $javaHome) {
    $env:JAVA_HOME = $javaHome
}
$mvnResult = mvn -B test 2>&1 | Out-String
$mvnExit = $LASTEXITCODE
$report += "Exit code: $mvnExit"
$summary = $mvnResult | Select-String -Pattern "Tests run:|BUILD SUCCESS|BUILD FAILURE" | Select-Object -Last 5
$summary | ForEach-Object { $report += $_.Line }
$report += ""

# --- Frontend: TypeScript + Vite build ---
$report += "------------------------------------------------------------"
$report += " FRONTEND (npm build)"
$report += "------------------------------------------------------------"
$frontendDir = Join-Path $root "frontend"
$npmResult = & npm --prefix $frontendDir run build 2>&1 | Out-String
$npmExit = $LASTEXITCODE
$report += "Exit code: $npmExit"
$npmSummary = $npmResult | Select-String -Pattern "error|ERROR|built in|vite" | Select-Object -Last 10
$npmSummary | ForEach-Object { $report += $_.Line }
$report += ""

# --- Config scan ---
$report += "------------------------------------------------------------"
$report += " CONFIGURATION SCAN"
$report += "------------------------------------------------------------"
$envPath = Join-Path $root ".env"
if (Test-Path $envPath) {
    $report += "[OK] .env file exists"
} else {
    $report += "[MISSING] .env file not found - copy .env.example to .env before Docker Compose"
}
$placeholders = @(
    "replace-with-strong-password",
    "replace-with-base64-encoded-256-bit-secret",
    "change-me"
)
$placeholderFound = $false
foreach ($ph in $placeholders) {
    $hits = Select-String -Pattern $ph -Path $root -Include ".env","*.properties","docker-compose.yml","*.yml" -ErrorAction SilentlyContinue | Where-Object { $_.Path -notlike "*target*" -and $_.Path -notlike "*node_modules*" }
    if ($hits) {
        $placeholderFound = $true
        $report += "[PLACEHOLDER] '$ph' found in:"
        $hits | ForEach-Object { $report += "    $($_.Path):$($_.LineNumber) - $($_.Line)" }
    }
}
if (-not $placeholderFound) {
    $report += "[OK] No placeholder values found in config files"
}

$report += ""
$report += " Prod-required env vars (must be set in .env for prod profile):"
$prodVars = @("DB_URL","DB_USERNAME","DB_PASSWORD","JWT_SECRET")
foreach ($v in $prodVars) {
    $val = [Environment]::GetEnvironmentVariable($v)
    if ($val) {
        $report += "    [SET] $v"
    } else {
        $report += "    [UNSET] $v - will cause prod startup failure"
    }
}
$report += " Optional v3 env vars:"
foreach ($v in @("AI_API_KEY","RESEND_API_KEY","GOOGLE_CLIENT_ID")) {
    $val = [Environment]::GetEnvironmentVariable($v)
    $report += "    $(if ($val) { '[SET]' } else { '[UNSET]' }) $v"
}
$report += ""

# --- Dependency / tool versions ---
$report += "------------------------------------------------------------"
$report += " TOOL VERSIONS"
$report += "------------------------------------------------------------"
$report += "Java: $(java -version 2>&1 | Select-Object -First 1)"
$report += "Maven: $(mvn -version 2>&1 | Select-Object -First 1)"
$report += "Node: $(node --version)"
$report += "npm: $(npm --version)"
$report += ""

$report += "============================================================"
$report += " END OF REPORT"
$report += "============================================================"

$report -join "`n" | Set-Content -Path $reportPath -Encoding UTF8
Write-Host "Debug report saved to: $reportPath"
