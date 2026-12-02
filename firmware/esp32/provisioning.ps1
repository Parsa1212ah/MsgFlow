param(
    [ValidateSet("menuconfig", "build", "flash")]
    [string]$action = "menuconfig",
    [string]$port = "com5"
)

$idfArgs = @(
    "--no-ccache",
    "-B", "build-provisioning",
    "-DSDKCONFIG=sdkconfig.provisioning",
    "-DSDKCONFIG_DEFAULTS=sdkconfig.defaults;sdkconfig.provisioning.defaults",
    "-DIDF_TARGET=esp32"
)

if ($action -eq "flash") {
    $idfArgs += @("-p", $port, "flash", "monitor")
} else {
    $idfArgs += $action
}

& idf.py @idfArgs
exit $LASTEXITCODE
