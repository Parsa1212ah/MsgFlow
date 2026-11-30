#include "esp_chip_info.h"
#include "esp_flash.h"
#include "esp_heap_caps.h"
#include "esp_log.h"
#include "esp_system.h"
#include "board_support.h"

void app_main(void)
{
    esp_chip_info_t chip;
    uint32_t flash_bytes = 0;
    esp_chip_info(&chip);
    ESP_ERROR_CHECK(esp_flash_get_size(NULL, &flash_bytes));
    ESP_LOGI("phase_a", "IDF=%s cores=%u revision=%u flash_bytes=%lu reset=%d",
             esp_get_idf_version(), chip.cores, chip.revision,
             (unsigned long)flash_bytes, (int)esp_reset_reason());
    ESP_LOGI("phase_a", "internal_free=%lu internal_largest=%lu",
             (unsigned long)heap_caps_get_free_size(MALLOC_CAP_INTERNAL | MALLOC_CAP_8BIT),
             (unsigned long)heap_caps_get_largest_free_block(MALLOC_CAP_INTERNAL | MALLOC_CAP_8BIT));
    ESP_LOGI("phase_a", "No modem commands, Wi-Fi, MQTT or credentials in this image");
#ifdef CONFIG_MSGFLOW_UART_LOOPBACK
    const esp_err_t result = board_uart_loopback();
    if (result != ESP_OK) {
        ESP_LOGE("phase_a", "UART_LOOPBACK_FAIL: %s", esp_err_to_name(result));
        return;
    }
    ESP_LOGI("phase_a", "UART_LOOPBACK_PASS");
#else
    ESP_LOGI("phase_a", "SAFE_BOOT: peripheral pins untouched; loopback disabled");
#endif
}
