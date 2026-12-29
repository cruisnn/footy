#pragma once
#include <cmath>
#include <cstdlib>
#include <iostream>

// Keep test checks enabled in Release builds too.
#define CHECK(expr) do { if (!(expr)) { \
    std::cerr << __FILE__ << ':' << __LINE__ << ": " #expr " failed\n"; \
    std::exit(EXIT_FAILURE); \
} } while (false)

inline bool Near(float a, float b, float tolerance = 0.0001f) {
    return std::abs(a-b) <= tolerance;
}
