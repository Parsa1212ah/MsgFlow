#include <stdio.h>
#include "sdkconfig.h"
#include "esp_chip_info.h"
#include "esp_flash.h"
#include "esp_heap_caps.h"
#include "esp_log.h"
#include "esp_system.h"
#include "driver/gpio.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "board_support.h"
#include "wifi_connectivity.h"
#ifdef CONFIG_MSGFLOW_MQTT_TEST
#include "mqtt_diagnostic.h"
#endif
#if defined(CONFIG_MSGFLOW_MQTT_SMS_TEST) || defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)
#include "mqtt_sms_test.h"
#endif
#ifdef CONFIG_MSGFLOW_MQTT_DEVICE_PING_TEST
#include "mqtt_device_ping.h"
#endif

static const char *TAG = "startup";

static void log_memory(const char *stage)
{
    const uint32_t caps = MALLOC_CAP_INTERNAL | MALLOC_CAP_8BIT;
    ESP_LOGI("memory", "stage=%s internal_free=%lu internal_min_free=%lu internal_largest=%lu",
             stage, (unsigned long)heap_caps_get_free_size(caps),
             (unsigned long)heap_caps_get_minimum_free_size(caps),
             (unsigned long)heap_caps_get_largest_free_block(caps));
}

void app_main(void)
{
    ESP_LOGI(TAG, "stage=app_entry IDF=%s reset_reason=%d", esp_get_idf_version(),
             (int)esp_reset_reason());
#ifdef CONFIG_MSGFLOW_WIFI_PROVISIONING
    ESP_LOGI(TAG, "stage=safety_policy first_boot_wifi_provisioning; no MQTT or modem operation");
#elif defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)
    ESP_LOGI(TAG, "stage=safety_policy persistent_customer_device_service SMS_only_after_valid_command no_SMS_at_boot");
#elif defined(CONFIG_MSGFLOW_MQTT_DEVICE_PING_TEST)
    ESP_LOGI(TAG, "stage=safety_policy opt_in_device_ping; no SIM800C or SMS operation");
#elif defined(CONFIG_MSGFLOW_MQTT_SMS_TEST)
    ESP_LOGI(TAG, "stage=safety_policy panel_sms_test_waits_for_command; no SMS at boot");
#elif defined(CONFIG_MSGFLOW_MQTT_TEST)
    ESP_LOGI(TAG, "stage=safety_policy opt_in_mqtt_tls_diagnostic; no modem or SMS operation");
#elif defined(CONFIG_MSGFLOW_WIFI_TEST)
    ESP_LOGI(TAG, "stage=safety_policy opt_in_wifi_test; no MQTT or modem operation");
#elif defined(CONFIG_MSGFLOW_SMS_TEST)
    ESP_LOGI(TAG, "stage=safety_policy one-shot authorized SMS test; no automatic resend or background operation");
#elif defined(CONFIG_MSGFLOW_AT_DIAGNOSTIC)
    ESP_LOGI(TAG, "stage=safety_policy bounded allowlisted AT diagnostic; no SMS, network clients or credential access");
#else
    ESP_LOGI(TAG, "stage=safety_policy no modem commands, network initialization or credential access");
#endif
    esp_chip_info_t chip;
    esp_chip_info(&chip);
    ESP_LOGI("chip", "model=%d cores=%u revision=%u features=0x%08lx",
             (int)chip.model, chip.cores, chip.revision, (unsigned long)chip.features);
    ESP_LOGI("flash", "stage=query configured_size=%s (not independent physical capacity evidence)",
             CONFIG_ESPTOOLPY_FLASHSIZE);
    uint32_t flash_bytes = 0;
    const esp_err_t flash_result = esp_flash_get_size(NULL, &flash_bytes);
    if (flash_result != ESP_OK) {
        ESP_LOGE("flash", "stage=query_failed error=%s", esp_err_to_name(flash_result));
    }
    ESP_ERROR_CHECK(flash_result);
    ESP_LOGI("flash", "stage=query_complete usable_bytes=%lu", (unsigned long)flash_bytes);
    /* Preserve the original diagnostic marker for existing HIL instructions. */
    ESP_LOGI("phase_a", "IDF=%s cores=%u revision=%u flash_bytes=%lu reset=%d",
             esp_get_idf_version(), chip.cores, chip.revision,
             (unsigned long)flash_bytes, (int)esp_reset_reason());
    log_memory("before_gpio_snapshot");
    ESP_LOGI("gpio", "stage=read_only_snapshot proposed_TX=25 proposed_RX=26 future_PWRKEY=27; no pin writes");
    /* Read configuration registers only. Do not enable inputs to sample levels. */
    const esp_err_t gpio_result = gpio_dump_io_configuration(stdout,
        (1ULL << GPIO_NUM_25) | (1ULL << GPIO_NUM_26) | (1ULL << GPIO_NUM_27));
    if (gpio_result != ESP_OK) {
        ESP_LOGW("gpio", "snapshot_unavailable error=%s", esp_err_to_name(gpio_result));
    }
    ESP_LOGI("gpio", "snapshot_complete; configuration is not wiring or voltage verification");
#if defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)
    ESP_LOGI("sim800c", "state=COMMAND_GATED service_enabled modem_access_only_after_valid_cloud_command");
    ESP_LOGI("at", "payloads_and_modem_identifiers_redacted automatic_SMS_disabled");
#elif defined(CONFIG_MSGFLOW_MQTT_SMS_TEST)
    ESP_LOGI("sim800c", "state=WAITING_FOR_PANEL_COMMAND sms_not_sent_at_boot=true");
    ESP_LOGI("at", "AT_preflight_and_SMS_only_after_valid_command; payloads_redacted");
#elif defined(CONFIG_MSGFLOW_MQTT_DEVICE_PING_TEST)
    ESP_LOGI("sim800c", "state=NOT_INITIALIZED device_ping_does_not_use_modem=true");
    ESP_LOGI("at", "state=INACTIVE no_AT_commands_or_SMS=true");
#elif defined(CONFIG_MSGFLOW_SMS_TEST)
    ESP_LOGI("sim800c", "state=SMS_TEST_PENDING bounded preflight and PDU submission configured");
    ESP_LOGI("at", "commands=AT,ATI,AT+CPIN?,AT+CREG?,AT+CSQ,AT+CMGF=0,AT+CMGS; payloads redacted");
#elif defined(CONFIG_MSGFLOW_AT_DIAGNOSTIC)
    ESP_LOGI("sim800c", "state=DIAGNOSTIC_PENDING bounded read-only AT sequence configured");
    ESP_LOGI("at", "commands=AT,ATI,AT+CPIN?,AT+CREG?,AT+CSQ raw identification and payload logging prohibited");
#else
    ESP_LOGI("sim800c", "state=NOT_INITIALIZED driver_not_implemented; no UART AT traffic");
    ESP_LOGI("at", "state=INACTIVE no commands/responses/timeouts observed; raw payload logging prohibited");
    ESP_LOGW("sim", "state=NOT_QUERIED SIM presence/PIN/readiness unknown");
#endif
#if defined(CONFIG_MSGFLOW_SMS_TEST) || defined(CONFIG_MSGFLOW_AT_DIAGNOSTIC) || \
    defined(CONFIG_MSGFLOW_MQTT_SMS_TEST) || defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)
#if defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)
    ESP_LOGI("registration", "state=NOT_QUERIED modem_is_initialized_only_for_sms_command=true");
#else
    ESP_LOGI("registration", "state=DIAGNOSTIC_PENDING command=AT+CREG? bounded polling enabled");
#endif
#else
    ESP_LOGW("registration", "state=NOT_QUERIED network registration command is outside SAFE_BOOT");
#endif
#if defined(CONFIG_MSGFLOW_MQTT_CLIENT)
#if defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)
    ESP_LOGI("wifi", "state=SERVICE_STARTS_STA reconnect_enabled=true credentials_not_logged=true");
    ESP_LOGI("mqtt_tls", "state=SERVICE_STARTS_WSS reconnect_enabled=true certificate_validation=required credentials_not_logged=true");
#else
    ESP_LOGI("wifi", "state=DIAGNOSTIC_PENDING STA_DHCP_MQTT_TLS configured; credentials not logged");
#endif
#elif defined(CONFIG_MSGFLOW_WIFI_TEST)
    ESP_LOGI("wifi", "state=DIAGNOSTIC_PENDING STA_DHCP_DNS_HTTPS configured; credentials not logged");
#else
    ESP_LOGI("wifi", "state=NOT_INITIALIZED diagnostic disabled; no credentials loaded");
#endif
#if defined(CONFIG_MSGFLOW_MQTT_CLIENT) && !defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)
    ESP_LOGI("mqtt_tls", "state=DIAGNOSTIC_PENDING MQTT3.1.1_TLS_QOS1 configured; credentials not logged");
#elif !defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)
    ESP_LOGI("mqtt_tls", "state=NOT_INITIALIZED client_not_implemented; DNS/TLS/auth not attempted");
#endif
#ifdef CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE
    ESP_LOGW(TAG, "stage=device_service enabled persistent=true per_device_credentials_required=true modem_wiring_gate=true");
    for (;;) {
        const esp_err_t result = msgflow_mqtt_sms_service_start();
        ESP_LOGE("mqtt_sms_service", "service_setup_failed error=%s retry_ms=10000",
                 esp_err_to_name(result));
        vTaskDelay(pdMS_TO_TICKS(10000));
    }
#elif defined(CONFIG_MSGFLOW_MQTT_SMS_TEST)
    ESP_LOGW(TAG, "stage=opt_in_mqtt_sms_test dynamic_destination=REDACTED bounded_window=true receipt_verification_required=true");
    const esp_err_t result = msgflow_mqtt_sms_test_start();
    if (result != ESP_OK) ESP_LOGE("mqtt_sms_test", "PANEL_SMS_TEST_STOPPED: %s", esp_err_to_name(result));
#elif defined(CONFIG_MSGFLOW_MQTT_DEVICE_PING_TEST)
    ESP_LOGW(TAG, "stage=opt_in_device_ping one_command_window=true sms_and_modem_disabled=true");
    const esp_err_t result = msgflow_mqtt_device_ping_test_start();
    if (result != ESP_OK) ESP_LOGE("mqtt_device_ping", "DEVICE_PING_INCOMPLETE: %s", esp_err_to_name(result));
#elif defined(CONFIG_MSGFLOW_SMS_TEST)
    ESP_LOGW(TAG, "stage=opt_in_sms_test physical receipt must be verified separately");
    esp_err_t result = board_sim800c_at_diagnostic();
    if (result != ESP_OK) {
        ESP_LOGE("sms_test", "PREFLIGHT_FAIL: %s; no SMS submitted", esp_err_to_name(result));
    } else {
        ESP_LOGI("sms_test", "preflight passed; entering one-shot PDU submission test");
        result = board_sim800c_sms_test();
        if (result != ESP_OK) ESP_LOGE("sms_test", "SMS_TEST_STOPPED: %s", esp_err_to_name(result));
        else ESP_LOGW("sms_test", "MODEM_ACCEPTED_ALL_SEGMENTS receipt_verified=false test_success=false");
    }
#elif defined(CONFIG_MSGFLOW_AT_DIAGNOSTIC)
    ESP_LOGI("phase_a", "AT diagnostic enabled; no SMS, Wi-Fi, MQTT or credentials in this image");
    ESP_LOGW(TAG, "stage=opt_in_at_diagnostic verified wiring and power required");
    const esp_err_t result = board_sim800c_at_diagnostic();
    if (result != ESP_OK) ESP_LOGE("sim800c", "AT_DIAGNOSTIC_FAIL: %s", esp_err_to_name(result));
    else ESP_LOGI("sim800c", "AT_DIAGNOSTIC_PASS");
#elif defined(CONFIG_MSGFLOW_WIFI_PROVISIONING)
    ESP_LOGI("wifi_setup", "stage=opt_in_ap_provisioning MQTT_not_attempted");
    const esp_err_t result = msgflow_wifi_provisioning_start();
    if (result != ESP_OK) ESP_LOGE("wifi_setup", "PROVISIONING_FAIL: %s", esp_err_to_name(result));
    else ESP_LOGI("wifi_setup", "PROVISIONING_ACTIVE_OR_STA_COMPLETE");
#elif defined(CONFIG_MSGFLOW_WIFI_TEST)
    ESP_LOGI("wifi", "stage=opt_in_wifi_test DNS_and_HTTPS_enabled MQTT_not_attempted");
    const esp_err_t result = msgflow_wifi_internet_test();
    if (result != ESP_OK) ESP_LOGE("wifi", "WIFI_TEST_FAIL: %s", esp_err_to_name(result));
    else ESP_LOGI("wifi", "WIFI_INTERNET_TEST_PASS");
#elif defined(CONFIG_MSGFLOW_MQTT_TEST)
    ESP_LOGW(TAG, "stage=opt_in_mqtt_tls_diagnostic one_bounded_publish; no SMS or modem operation");
    const esp_err_t result = msgflow_mqtt_diagnostic_start();
    if (result != ESP_OK) ESP_LOGE("mqtt_tls", "MQTT_DIAGNOSTIC_FAIL: %s", esp_err_to_name(result));
    else ESP_LOGI("mqtt_tls", "MQTT_DIAGNOSTIC_PASS broker_publish_ack=true");
#elif defined(CONFIG_MSGFLOW_UART_LOOPBACK)
    ESP_LOGW(TAG, "stage=opt_in_loopback build flags assert board confirmed and modem disconnected; not physical proof");
    const esp_err_t result = board_uart_loopback();
    if (result != ESP_OK) {
        ESP_LOGE("phase_a", "UART_LOOPBACK_FAIL: %s", esp_err_to_name(result));
        log_memory("loopback_failed");
        ESP_LOGE(TAG, "stage=diagnostics_complete outcome=loopback_failed; returning");
        return;
    }
    ESP_LOGI("phase_a", "UART_LOOPBACK_PASS");
#else
    ESP_LOGI("phase_a", "No modem commands, Wi-Fi, MQTT or credentials in this image");
    ESP_LOGI("uart", "state=NOT_INITIALIZED UART1 hardware test disabled; console UART is separate");
    ESP_LOGI("phase_a", "SAFE_BOOT: peripheral pins untouched; loopback disabled");
#endif
    log_memory("diagnostics_complete");
    ESP_LOGI(TAG, "stage=diagnostics_complete returning from app_main is expected; no background modem/network tasks");
}
