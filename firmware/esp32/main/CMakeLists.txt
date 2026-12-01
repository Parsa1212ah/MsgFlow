idf_component_register(SRCS "app_main.c" INCLUDE_DIRS "."
    REQUIRES board_support esp_system spi_flash esp_driver_gpio)
