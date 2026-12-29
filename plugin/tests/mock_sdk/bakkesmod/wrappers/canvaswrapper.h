#pragma once
#include "wrapperstructs.h"
#include <string>
#include <vector>

struct MockFrame {
    std::vector<Vector> projected;
    std::vector<LinearColor> colors;
    std::vector<std::string> strings;
    std::vector<Vector2F> fills;
    int positions{}, lines{}, boxes{};
};

struct CanvasWrapper {
    MockFrame* frame;
    void SetPosition(Vector2F) { ++frame->positions; }
    void SetColor(LinearColor color) { frame->colors.push_back(color); }
    void DrawBox(Vector2F) { ++frame->boxes; }
    void FillBox(Vector2F size) { frame->fills.push_back(size); }
    void DrawString(std::string text, float, float) { frame->strings.push_back(text); }
    void DrawLine(Vector2F, Vector2F, float) { ++frame->lines; }
    Vector2F ProjectF(Vector v) { frame->projected.push_back(v); return {v.Y, v.Z}; }
};
