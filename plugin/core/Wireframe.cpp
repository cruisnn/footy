#include "Wireframe.h"

namespace footy {

std::array<Segment3D, 21> BuildWireframe(Vec3 location, Quat orientation, float wireframeScale) {
    constexpr Vec3 center{13.87566f, 0, 20.75499f};
    constexpr Vec3 half{118.0074f/2, 84.1994f/2, 36.1590f/2};
    auto world = [&](Vec3 p) {
        return location + RotateVec((center + p) * wireframeScale, orientation);
    };
    std::array<Segment3D, 21> lines{};
    std::size_t count = 0;
    auto line = [&](Vec3 a, Vec3 b, SegmentRole role, float width) {
        lines[count++] = {world(a), world(b), role, width};
    };
    for (float i : {-1.f, 1.f}) {
        for (float j : {-1.f, 1.f}) {
            const float x = i*half.x, y = j*half.y, z = j*half.z;
            line({-half.x,i*half.y,z}, {half.x,i*half.y,z}, SegmentRole::BoxEdge, 2);
            line({x,-half.y,z}, {x,half.y,z}, SegmentRole::BoxEdge, 2);
            line({x,y,-half.z}, {x,y,half.z}, SegmentRole::BoxEdge, 2);
        }
    }
    const Vec3 tip{half.x+42,0,0};
    line({half.x,0,0}, tip, SegmentRole::NoseArrow, 5);
    for (float side : {-1.f, 1.f}) {
        line(tip, {tip.x-18,side*14,0}, SegmentRole::NoseArrow, 5);
        for (float x : {0.f, 25.f}) {
            line({x-20,side*24,half.z}, {x,0,half.z}, SegmentRole::RoofChevron, 4);
        }
        line({-42,side*27,-half.z}, {42,side*27,-half.z}, SegmentRole::UnderbodyRail, 3);
    }
    return lines;
}

bool ClipSegmentToCameraNearPlane(Vec3 a, Vec3 b, Vec3 camPos, Vec3 camForward,
                                  float nearDist, Vec3& outA, Vec3& outB) {
    const float da = Dot(a-camPos, camForward) - nearDist;
    const float db = Dot(b-camPos, camForward) - nearDist;
    if (!std::isfinite(da) || !std::isfinite(db) || (da < 0 && db < 0)) return false;
    outA = a;
    outB = b;
    if (da < 0) outA = a + (b-a) * (da/(da-db));
    if (db < 0) outB = b + (a-b) * (db/(db-da));
    return true;
}

} // namespace footy
