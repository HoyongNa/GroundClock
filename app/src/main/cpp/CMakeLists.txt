cmake_minimum_required(VERSION 3.22.1)
project(groundclock_core C)

add_library(groundclock_core SHARED
    clock_jni_bridge.c
)

target_compile_options(groundclock_core PRIVATE -O2 -std=c11 -ffp-contract=off -Wall -Wextra -Werror)
target_link_options(groundclock_core PRIVATE -Wl,-z,max-page-size=16384)
target_link_libraries(groundclock_core log)
