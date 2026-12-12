param(
    [ValidateSet("prepare", "build", "flash", "flash-monitor")]
    [string]$Action = "prepare",
    [string]$Port = "COM5"
)

$ErrorActionPreference = "Stop"
$projectDir = $PSScriptRoot
$mqttConfig = Join-Path $projectDir "sdkconfig.mqtt"
$pingConfig = Join-Path $projectDir "sdkconfig.device-ping"
if (-not (Test-Path -LiteralPath $mqttConfig)) {
    throw "Create the ignored sdkconfig.mqtt profile first; do not put credentials in the repository."
}
if (-not (Test-Path -LiteralPath $pingConfig)) {
    Copy-Item -LiteralPath $mqttConfig -Destination $pingConfig
}

$lines = [System.Collections.Generic.List[string]]::new()
$lines.AddRange([string[]](Get-Content -LiteralPath $pingConfig))
function Set-SdkLine([string]$Key, [string]$Line) {
    $pattern = "^(?:$([regex]::Escape($Key))=|# $([regex]::Escape($Key)) is not set$)"
    for ($i = 0; $i -lt $lines.Count; $i++) {
        if ($lines[$i] -match $pattern) { $lines[$i] = $Line; return }
    }
    $lines.Add($Line)
}
function Get-SdkValue([string]$Key) {
    $prefix = "$Key=`""
    foreach ($line in $lines) {
        if ($line.StartsWith($prefix)) { return $line.Substring($prefix.Length).TrimEnd('"') }
    }
    return ""
}

Set-SdkLine "CONFIG_MSGFLOW_MQTT_TEST" "CONFIG_MSGFLOW_MQTT_TEST=y"
Set-SdkLine "CONFIG_MSGFLOW_MQTT_DEVICE_PING_TEST" "CONFIG_MSGFLOW_MQTT_DEVICE_PING_TEST=y"
Set-SdkLine "CONFIG_MSGFLOW_MQTT_TEST_TIMEOUT_MS" "CONFIG_MSGFLOW_MQTT_TEST_TIMEOUT_MS=300000"
Set-SdkLine "CONFIG_MSGFLOW_MQTT_SMS_TEST" "# CONFIG_MSGFLOW_MQTT_SMS_TEST is not set"
Set-SdkLine "CONFIG_MSGFLOW_SMS_TEST" "# CONFIG_MSGFLOW_SMS_TEST is not set"
Set-SdkLine "CONFIG_MSGFLOW_AT_DIAGNOSTIC" "# CONFIG_MSGFLOW_AT_DIAGNOSTIC is not set"
Set-SdkLine "CONFIG_MSGFLOW_UART_LOOPBACK" "# CONFIG_MSGFLOW_UART_LOOPBACK is not set"
[System.IO.File]::WriteAllLines($pingConfig, $lines, [System.Text.UTF8Encoding]::new($false))

if ($Action -eq "prepare") {
    Write-Output "device_ping_profile=prepared; set a unique device MQTT username/password in ignored sdkconfig.device-ping"
    exit 0
}

$profileUsername = Get-SdkValue "CONFIG_MSGFLOW_MQTT_USERNAME"
$profilePassword = Get-SdkValue "CONFIG_MSGFLOW_MQTT_PASSWORD"
if ($Action -in @("flash", "flash-monitor")) {
    $diagnosticUsername = ""
    $diagnosticPassword = ""
    foreach ($line in Get-Content -LiteralPath $mqttConfig) {
        if ($line.StartsWith('CONFIG_MSGFLOW_MQTT_USERNAME="')) { $diagnosticUsername = $line.Split('=', 2)[1].Trim('"') }
        if ($line.StartsWith('CONFIG_MSGFLOW_MQTT_PASSWORD="')) { $diagnosticPassword = $line.Split('=', 2)[1].Trim('"') }
    }
    if ([string]::IsNullOrWhiteSpace($profileUsername) -or [string]::IsNullOrWhiteSpace($profilePassword) -or
        $profileUsername -eq $diagnosticUsername -or $profilePassword -eq $diagnosticPassword) {
        throw "Flash blocked: sdkconfig.device-ping must contain the device-specific MQTT credentials, different from the shared diagnostic profile."
    }
    if ($lines -contains "CONFIG_MSGFLOW_DEVICE_ENROLLMENT=y" -and
        [string]::IsNullOrWhiteSpace($env:MSGFLOW_DEVICE_BOOTSTRAP_TOKEN)) {
        throw "Enrollment is enabled; set the temporary device bootstrap token in the local environment before flashing."
    }
}

Push-Location $projectDir
try {
    $defaults = "sdkconfig.defaults;sdkconfig.mqtt.defaults;sdkconfig.device-ping.defaults"
    & idf.py --no-ccache -B build-device-ping "-DSDKCONFIG=sdkconfig.device-ping" "-DSDKCONFIG_DEFAULTS=$defaults" "-DIDF_TARGET=esp32" build
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    if ($Action -in @("flash", "flash-monitor")) {
        if ($Action -eq "flash-monitor") { & idf.py --no-ccache -B build-device-ping -p $Port flash monitor }
        else { & idf.py --no-ccache -B build-device-ping -p $Port flash }
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
} finally {
    Pop-Location
}
