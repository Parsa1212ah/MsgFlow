param(
    [Parameter(Mandatory = $true)]
    [ValidateSet("prepare", "menuconfig", "build", "flash", "flash-monitor")]
    [string]$Action,
    [string]$Port = "COM5"
)

$ErrorActionPreference = "Stop"
$projectDir = $PSScriptRoot
$mqttConfig = Join-Path $projectDir "sdkconfig.mqtt"
$panelConfig = Join-Path $projectDir "sdkconfig.paneltest"
$serviceConfig = Join-Path $projectDir "sdkconfig.device-service"

if (-not (Test-Path -LiteralPath $mqttConfig)) {
    throw "Create and verify the ignored sdkconfig.mqtt staging profile first."
}
if (-not (Test-Path -LiteralPath $serviceConfig)) {
    $seed = if (Test-Path -LiteralPath $panelConfig) { $panelConfig } else { $mqttConfig }
    Copy-Item -LiteralPath $seed -Destination $serviceConfig
}

function Set-SdkConfigEntry([System.Collections.Generic.List[string]]$Lines, [string]$Entry) {
    if ($Entry -match '^# (CONFIG_[A-Za-z0-9_]+) is not set$') {
        $symbol = $Matches[1]
    } elseif ($Entry -match '^(CONFIG_[A-Za-z0-9_]+)=') {
        $symbol = $Matches[1]
    } else {
        throw "Invalid sdkconfig entry."
    }
    $pattern = "^(CONFIG_$([regex]::Escape($symbol.Substring(7)))=|# CONFIG_$([regex]::Escape($symbol.Substring(7))) is not set$)"
    $found = $false
    for ($i = $Lines.Count - 1; $i -ge 0; $i--) {
        if ($Lines[$i] -match $pattern) {
            if (-not $found) {
                $Lines[$i] = $Entry
                $found = $true
            } else {
                $Lines.RemoveAt($i)
            }
        }
    }
    if (-not $found) { $Lines.Add($Entry) }
}

$lines = [System.Collections.Generic.List[string]]::new()
$lines.AddRange([string[]](Get-Content -LiteralPath $serviceConfig))
$profile = @(
    "# CONFIG_ESPTOOLPY_FLASHSIZE_2MB is not set",
    "CONFIG_ESPTOOLPY_FLASHSIZE_4MB=y",
    "# CONFIG_PARTITION_TABLE_SINGLE_APP is not set",
    "CONFIG_PARTITION_TABLE_SINGLE_APP_LARGE=y",
    "CONFIG_ESP_TASK_WDT_PANIC=y",
    "CONFIG_ESP_TASK_WDT_TIMEOUT_S=60",
    "CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE=y",
    "CONFIG_MSGFLOW_BOARD_CONFIRMED=y",
    "CONFIG_MSGFLOW_MODEM_WIRING_VERIFIED=y",
    "# CONFIG_MSGFLOW_MODEM_DISCONNECTED is not set",
    "# CONFIG_MSGFLOW_UART_LOOPBACK is not set",
    "# CONFIG_MSGFLOW_SMS_TEST is not set",
    "# CONFIG_MSGFLOW_AT_DIAGNOSTIC is not set",
    "# CONFIG_MSGFLOW_WIFI_TEST is not set",
    "# CONFIG_MSGFLOW_WIFI_PROVISIONING is not set",
    "# CONFIG_MSGFLOW_MQTT_TEST is not set",
    "# CONFIG_MSGFLOW_MQTT_SMS_TEST is not set",
    "# CONFIG_MSGFLOW_MQTT_DEVICE_PING_TEST is not set",
    "# CONFIG_MSGFLOW_DEVICE_ENROLLMENT is not set"
)
foreach ($entry in $profile) { Set-SdkConfigEntry $lines $entry }
[System.IO.File]::WriteAllLines($serviceConfig, $lines, [System.Text.UTF8Encoding]::new($false))

if ($Action -eq "prepare") {
    Write-Output "device_service_profile=prepared; credentials remain local in ignored sdkconfig.device-service"
    Write-Output "Set a unique per-device MQTT principal before build/flash; the shared diagnostic principal is rejected for flashing."
    exit 0
}

if ($Action -eq "flash" -or $Action -eq "flash-monitor") {
    function Get-LocalSdkValue([string]$Path, [string]$Name) {
        if (-not (Test-Path -LiteralPath $Path)) { return "" }
        $prefix = "CONFIG_$Name=`""
        $line = Get-Content -LiteralPath $Path | Where-Object { $_.StartsWith($prefix) } | Select-Object -First 1
        if ($null -eq $line -or -not $line.EndsWith('"')) { return "" }
        return $line.Substring($prefix.Length, $line.Length - $prefix.Length - 1)
    }
    $diagnosticUser = Get-LocalSdkValue $mqttConfig "MSGFLOW_MQTT_USERNAME"
    $diagnosticPassword = Get-LocalSdkValue $mqttConfig "MSGFLOW_MQTT_PASSWORD"
    $deviceUser = Get-LocalSdkValue $serviceConfig "MSGFLOW_MQTT_USERNAME"
    $devicePassword = Get-LocalSdkValue $serviceConfig "MSGFLOW_MQTT_PASSWORD"
    if ([string]::IsNullOrWhiteSpace($diagnosticUser) -or
        [string]::IsNullOrWhiteSpace($diagnosticPassword) -or
        [string]::IsNullOrWhiteSpace($deviceUser) -or
        [string]::IsNullOrWhiteSpace($devicePassword)) {
        throw "Flash blocked: configure nonempty staging and per-device MQTT credentials in ignored sdkconfig files."
    }
    if ($deviceUser -eq $diagnosticUser -or $devicePassword -eq $diagnosticPassword) {
        throw "Flash blocked: the always-on service must use a unique per-device MQTT principal, not the shared diagnostic credential."
    }
}

Push-Location $projectDir
try {
    # idf_monitor can receive U+FFFD from the serial stream. Keep the Windows
    # CP1252 console from crashing while forwarding that diagnostic output.
    $previousPythonIoEncoding = $env:PYTHONIOENCODING
    $env:PYTHONIOENCODING = "utf-8"
    $defaults = "sdkconfig.defaults;sdkconfig.mqtt.defaults;sdkconfig.device-service.defaults"
    $idfArgs = @("--no-ccache", "-B", "build-device-service", "-DSDKCONFIG=sdkconfig.device-service",
        "-DSDKCONFIG_DEFAULTS=$defaults", "-DIDF_TARGET=esp32")
    if ($Action -eq "menuconfig") {
        & idf.py @idfArgs menuconfig
    } elseif ($Action -eq "build") {
        & idf.py @idfArgs build
    } elseif ($Action -eq "flash") {
        & idf.py @idfArgs -p $Port flash
    } elseif ($Action -eq "flash-monitor") {
        & idf.py @idfArgs -p $Port flash monitor
    }
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally {
    Pop-Location
    if ($null -eq $previousPythonIoEncoding) {
        Remove-Item Env:PYTHONIOENCODING -ErrorAction SilentlyContinue
    } else {
        $env:PYTHONIOENCODING = $previousPythonIoEncoding
    }
}
