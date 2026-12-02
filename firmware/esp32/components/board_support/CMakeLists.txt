set(board_support_sources
    "board_support.c" "sim800c_uart.c" "sim800c_at_diagnostic.c" "sim800c_sms_test.c")
if(CONFIG_MSGFLOW_WIFI_TEST)
    list(APPEND board_support_sources "wifi_connectivity.c" "wifi_provisioning.c")
endif()

idf_component_register(SRCS ${board_support_sources} INCLUDE_DIRS "include"
    REQUIRES esp_driver_uart esp_driver_gpio esp_timer esp_hw_support nvs_flash
        phone_normalization sms_pdu
    PRIV_REQUIRES esp_wifi esp_netif esp_event esp_http_client esp_http_server
        mbedtls lwip)

if(CONFIG_MSGFLOW_SMS_TEST)
    if(NOT DEFINED MSGFLOW_SMS_TEST_DESTINATION OR MSGFLOW_SMS_TEST_DESTINATION STREQUAL "")
        message(FATAL_ERROR "MSGFLOW_SMS_TEST_DESTINATION is required for the SMS test build")
    endif()
    target_compile_definitions(${COMPONENT_LIB} PRIVATE
        "MSGFLOW_SMS_TEST_DESTINATION=\"${MSGFLOW_SMS_TEST_DESTINATION}\"")
endif()
