#pragma once

#include "MathTypes.h"
#include <array>

namespace footy {

enum class SegmentRole { BoxEdge, NoseArrow, RoofChevron, UnderbodyRail };
struct Segment3D { Vec3 a, b; SegmentRole role; float thickness; };

std::array<Segment3D, 21> BuildWireframe(Vec3 location, Quat orientation, float wireframeScale = 1.15f);
bool ClipSegmentToCameraNearPlane(Vec3 a, Vec3 b, Vec3 camPos, Vec3 camForward,
                                  float nearDist, Vec3& outA, Vec3& outB);

} // namespace footy
