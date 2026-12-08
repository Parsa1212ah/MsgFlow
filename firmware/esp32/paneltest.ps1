param(
    [Parameter(Mandatory = $true)]
    [ValidateSet("prepare", "build", "flash", "flash-monitor")]
    [string]$Action,
    [string]$Port = "COM5"
)

$ErrorActionPreference = "Stop"
$projectDir = $PSScriptRoot
$mqttConfig = Join-Path $projectDir "sdkconfig.mqtt"
$panelConfig = Join-Path $projectDir "sdkconfig.paneltest"

if (-not (Test-Path -LiteralPath $mqttConfig)) {
    throw "Create and verify the ignored sdkconfig.mqtt staging profile first."
}
if (-not (Test-Path -LiteralPath $panelConfig)) {
    Copy-Item -LiteralPath $mqttConfig -Destination $panelConfig
}

# Keep staging credentials local while setting only the explicit physical-test gates.
$lines = [System.Collections.Generic.List[string]]::new()
$lines.AddRange([string[]](Get-Content -LiteralPath $panelConfig))
$required = @(
    "CONFIG_MSGFLOW_MQTT_TEST=y",
    "CONFIG_MSGFLOW_MQTT_SMS_TEST=y",
    "CONFIG_MSGFLOW_BOARD_CONFIRMED=y",
    "CONFIG_MSGFLOW_MODEM_WIRING_VERIFIED=y",
    "CONFIG_MSGFLOW_MQTT_TEST_TIMEOUT_MS=300000"
)
foreach ($entry in $required) {
    $key = $entry.Substring(0, $entry.IndexOf("="))
    $found = $false
    for ($i = 0; $i -lt $lines.Count; $i++) {
        if ($lines[$i] -match "^(CONFIG_$([regex]::Escape($key.Substring(7)))=|# CONFIG_$([regex]::Escape($key.Substring(7))) is not set$)") {
            $lines[$i] = $entry
            $found = $true
            break
        }
    }
    if (-not $found) { $lines.Add($entry) }
}
[System.IO.File]::WriteAllLines($panelConfig, $lines, [System.Text.UTF8Encoding]::new($false))

if ($Action -eq "prepare") {
    Write-Output "paneltest_profile=prepared; local credentials remain in ignored sdkconfig.paneltest"
    exit 0
}

Push-Location $projectDir
try {
    $defaults = "sdkconfig.defaults;sdkconfig.mqtt.defaults;sdkconfig.paneltest.defaults"
    if ($Action -eq "build") {
        $destination = $env:MSGFLOW_TEST_DESTINATION
        if ([string]::IsNullOrWhiteSpace($destination)) {
            $destination = Read-Host "Previously authorized test destination (local only)"
        }
        if ([string]::IsNullOrWhiteSpace($destination)) { throw "A test destination is required." }
        & idf.py --no-ccache -B build-paneltest "-DSDKCONFIG=sdkconfig.paneltest" "-DSDKCONFIG_DEFAULTS=$defaults" "-DIDF_TARGET=esp32" "-DMSGFLOW_SMS_TEST_DESTINATION=$destination" build
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    } elseif ($Action -eq "flash") {
        & idf.py --no-ccache -B build-paneltest -p $Port flash
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    } elseif ($Action -eq "flash-monitor") {
        & idf.py --no-ccache -B build-paneltest -p $Port flash monitor
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
} finally {
    Pop-Location
}
