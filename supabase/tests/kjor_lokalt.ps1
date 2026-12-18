# Kjører v3-migrasjonene, startinnholdet og testene (v3_tilgang, v3_justeringer, v3_fpn) i en egen, midlertidig
# lokal Postgres-klynge. Rører verken Postgres-tjenesten, postgres-passordet eller
# den ekte Supabase-databasen.
#
# Bruk:  powershell -ExecutionPolicy Bypass -File supabase\tests\kjor_lokalt.ps1 [-Mappe <scratch>] [-Port 54329]
#        [-EkstraSeed <sti til privat seed-fil utenfor repoet, f.eks. ..\plan\seed_fpn_punkter.sql>]
#
# To scenarier kjøres:
#   tom   - tomt prosjekt (nytt lag): grunnmuren lager de felles tabellene
#   som20 - prosjekt der 2.0 finnes (som i dag): grunnmuren skal ikke røre 2.0-tabellene

param(
  [string]$Mappe = (Join-Path $env:TEMP 'pg-v3'),
  [int]$Port = 54329,
  [string]$PgBin = 'C:\Program Files\PostgreSQL\17\bin',
  [string]$EkstraSeed = ''
)

$ErrorActionPreference = 'Stop'
$supabase = Split-Path -Parent $PSScriptRoot
$tests = $PSScriptRoot
$data = Join-Path $Mappe 'data'
$logg = Join-Path $Mappe 'server.log'
$env:PGCLIENTENCODING = 'UTF8'
$env:PGHOST = 'localhost'
$env:PGPORT = "$Port"
$env:PGUSER = 'postgres'
Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue

function Invoke-Psql([string]$Db, [string]$Fil, [string]$Ut, [string[]]$Ekstra = @()) {
  $psqlArg = @('-X', '-d', $Db, '-v', 'ON_ERROR_STOP=1') + $Ekstra + @('-f', $Fil)
  $kmd = '"' + (Join-Path $PgBin 'psql.exe') + '" ' + (($psqlArg | ForEach-Object { '"' + $_ + '"' }) -join ' ') + ' >> "' + $Ut + '" 2>&1'
  cmd /c $kmd
  return $LASTEXITCODE
}

if (Test-Path $data) { Remove-Item -Recurse -Force $data }
New-Item -ItemType Directory -Force $Mappe | Out-Null

cmd /c ('"' + (Join-Path $PgBin 'initdb.exe') + '" -A trust -U postgres -D "' + $data + '" -E UTF8 --no-locale > NUL 2>&1')
if ($LASTEXITCODE -ne 0) { throw "initdb feilet" }
# Via cmd med utdata til NUL: ellers holder PowerShell-røret pg_ctl åpent og skriptet henger.
cmd /c ('"' + (Join-Path $PgBin 'pg_ctl.exe') + '" -D "' + $data + '" -l "' + $logg + '" -o "-p ' + $Port + ' -c listen_addresses=localhost" -w start > NUL 2>&1')
if ($LASTEXITCODE -ne 0) { throw "Klarte ikke å starte testklyngen (se $logg)" }

$totalOk = 0; $totalFeil = 0; $feilLinjer = @()
try {
  # Bare v3-migrasjonene: scenariene etterligner selv et tomt prosjekt og et 2.0-prosjekt (lokal_2_0_stub.sql).
  # 2.0-migrasjonene trenger hele Supabase (auth, pg_net) og testes mot en ekte Supabase-database.
  $migrasjoner = Get-ChildItem (Join-Path $supabase 'migrations') -Filter *_v3_*.sql | Sort-Object Name
  $seed = Join-Path $supabase 'seed\felles_startinnhold.sql'

  foreach ($scenario in @('tom', 'som20')) {
    $ut = Join-Path $Mappe "$scenario.txt"
    if (Test-Path $ut) { Remove-Item $ut }
    cmd /c ('"' + (Join-Path $PgBin 'createdb.exe') + '" ' + $scenario + ' > NUL 2>&1')

    $steg = @((Join-Path $tests 'lokal_oppsett.sql'))
    if ($scenario -eq 'som20') { $steg += (Join-Path $tests 'lokal_2_0_stub.sql') }
    $steg += $migrasjoner.FullName
    $steg += $seed
    $steg += $seed   # to ganger: startinnholdet skal tåle å kjøres på nytt
    if ($EkstraSeed) { $steg += $EkstraSeed; $steg += $EkstraSeed }   # privat punkttekst, også to ganger

    foreach ($fil in $steg) {
      $kode = Invoke-Psql $scenario $fil $ut
      if ($kode -ne 0) {
        $totalFeil++
        $feilLinjer += "[$scenario] oppsett feilet i $(Split-Path -Leaf $fil) (se $ut)"
        break
      }
    }
    if ($kode -ne 0) { continue }

    $forventet = if ($scenario -eq 'tom') { '5' } else { '0' }
    $testUt = Join-Path $Mappe "$scenario-test.txt"
    if (Test-Path $testUt) { Remove-Item $testUt }
    # Testfilene kjøres i rekkefølge i samme database; de to siste bygger på
    # testhjelperne og de oppdiktede personene fra v3_tilgang_test.sql.
    foreach ($testfil in @('v3_tilgang_test.sql', 'v3_justeringer_test.sql', 'v3_fpn_test.sql')) {
      $psqlArg = @('-X', '-d', $scenario, '-v', 'ON_ERROR_STOP=0', '-v', "forventet_v3_regler=$forventet", '-f', (Join-Path $tests $testfil))
      $kmd = '"' + (Join-Path $PgBin 'psql.exe') + '" ' + (($psqlArg | ForEach-Object { '"' + $_ + '"' }) -join ' ') + ' >> "' + $testUt + '" 2>&1'
      cmd /c $kmd
    }

    $linjer = Get-Content $testUt -Encoding UTF8
    $ok = @($linjer | Where-Object { $_ -match 'NOTICE:\s+OK:' })
    $feil = @($linjer | Where-Object { $_ -match 'ERROR:' })
    $totalOk += $ok.Count; $totalFeil += $feil.Count
    $feilLinjer += $feil | ForEach-Object { "[$scenario] $_" }
    Write-Host ("[{0}] bestått: {1}  feilet: {2}" -f $scenario, $ok.Count, $feil.Count)
  }
}
finally {
  cmd /c ('"' + (Join-Path $PgBin 'pg_ctl.exe') + '" -D "' + $data + '" -m fast -w stop > NUL 2>&1')
}

Write-Host ''
Write-Host ("Totalt bestått: {0}  feilet: {1}" -f $totalOk, $totalFeil)
$feilLinjer | ForEach-Object { Write-Host $_ }
if ($totalFeil -gt 0) { exit 1 } else { exit 0 }
