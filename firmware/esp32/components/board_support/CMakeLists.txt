idf_component_register(SRCS "board_support.c" "sim800c_at_diagnostic.c" INCLUDE_DIRS "include"
    REQUIRES esp_driver_uart esp_driver_gpio esp_timer)
