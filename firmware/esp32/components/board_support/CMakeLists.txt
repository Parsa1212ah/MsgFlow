set(board_support_sources
    "board_support.c" "sim800c_uart.c" "sim800c_at_engine.c"
    "sim800c_at_diagnostic.c" "sim800c_sms_test.c")
set(board_support_embed_files)
if(CONFIG_MSGFLOW_WIFI_TEST)
    list(APPEND board_support_sources "wifi_connectivity.c" "wifi_provisioning.c")
    list(APPEND board_support_embed_files "certs/isrg-root-x2.pem")
endif()
if(CONFIG_MSGFLOW_MQTT_TEST)
    list(APPEND board_support_sources "mqtt_diagnostic.c")
endif()
if(CONFIG_MSGFLOW_DEVICE_ENROLLMENT)
    list(APPEND board_support_sources "device_enrollment.c")
endif()
if(CONFIG_MSGFLOW_MQTT_SMS_TEST)
    list(APPEND board_support_sources "mqtt_sms_test.c")
endif()
idf_component_register(SRCS ${board_support_sources} INCLUDE_DIRS "include"
    EMBED_TXTFILES ${board_support_embed_files}
    REQUIRES esp_driver_uart esp_driver_gpio esp_timer esp_hw_support nvs_flash
        phone_normalization sms_pdu
    PRIV_REQUIRES esp_wifi esp_netif esp_event esp_http_client esp_http_server
        mqtt esp-tls mbedtls lwip json esp_app_format)

if(CONFIG_MSGFLOW_SMS_TEST)
    if(NOT DEFINED MSGFLOW_SMS_TEST_DESTINATION OR MSGFLOW_SMS_TEST_DESTINATION STREQUAL "")
        message(FATAL_ERROR "MSGFLOW_SMS_TEST_DESTINATION is required for the SMS test build")
    endif()
    target_compile_definitions(${COMPONENT_LIB} PRIVATE
        "MSGFLOW_SMS_TEST_DESTINATION=\"${MSGFLOW_SMS_TEST_DESTINATION}\"")
endif()
if(CONFIG_MSGFLOW_DEVICE_ENROLLMENT)
    set(_msgflow_bootstrap_token "$ENV{MSGFLOW_DEVICE_BOOTSTRAP_TOKEN}")
    string(LENGTH "${_msgflow_bootstrap_token}" _msgflow_bootstrap_token_length)
    if(NOT _msgflow_bootstrap_token MATCHES "^[0-9A-Fa-f]+$" OR NOT _msgflow_bootstrap_token_length EQUAL 64)
        message(FATAL_ERROR "Device enrollment requires a local 64-hex MSGFLOW_DEVICE_BOOTSTRAP_TOKEN environment variable")
    endif()
    configure_file("${CMAKE_CURRENT_LIST_DIR}/device_enrollment_secret.h.in"
        "${CMAKE_CURRENT_BINARY_DIR}/device_enrollment_secret.h" @ONLY)
    target_include_directories(${COMPONENT_LIB} PRIVATE "${CMAKE_CURRENT_BINARY_DIR}")
endif()
if(CONFIG_MSGFLOW_MQTT_SMS_TEST)
    if(NOT DEFINED MSGFLOW_SMS_TEST_DESTINATION OR MSGFLOW_SMS_TEST_DESTINATION STREQUAL "")
        message(FATAL_ERROR "MSGFLOW_SMS_TEST_DESTINATION is required for the MQTT SMS test build")
    endif()
    target_compile_definitions(${COMPONENT_LIB} PRIVATE
        "MSGFLOW_SMS_TEST_DESTINATION=\"${MSGFLOW_SMS_TEST_DESTINATION}\"")
endif()
