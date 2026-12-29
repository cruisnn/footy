#pragma once

#include <algorithm>
#include <cmath>

namespace footy {

constexpr float Pi = 3.14159265358979323846f;
constexpr float DegPerRad = 180.0f / Pi;

struct Vec2 { float x{}, y{}; };
struct Vec3 { float x{}, y{}, z{}; };
struct Quat { float w{1}, x{}, y{}, z{}; };
struct UnrealRotator { int pitch{}, yaw{}, roll{}; };
struct Basis3 { Vec3 forward, right, up; };

inline Vec3 operator+(Vec3 a, Vec3 b) { return {a.x+b.x, a.y+b.y, a.z+b.z}; }
inline Vec3 operator-(Vec3 a, Vec3 b) { return {a.x-b.x, a.y-b.y, a.z-b.z}; }
inline Vec3 operator*(Vec3 a, float k) { return {a.x*k, a.y*k, a.z*k}; }
inline float Dot(Vec3 a, Vec3 b) { return a.x*b.x + a.y*b.y + a.z*b.z; }
inline float Dot(Quat a, Quat b) { return a.x*b.x + a.y*b.y + a.z*b.z + a.w*b.w; }
inline float Length(Vec3 v) { return std::sqrt(Dot(v, v)); }
inline Vec3 Cross(Vec3 a, Vec3 b) {
    return {a.y*b.z-a.z*b.y, a.z*b.x-a.x*b.z, a.x*b.y-a.y*b.x};
}

inline Quat Normalize(Quat q) {
    const float mag = std::sqrt(Dot(q, q));
    if (!(mag > 0) || !std::isfinite(mag)) return {};
    return {q.w/mag, q.x/mag, q.y/mag, q.z/mag};
}

// UE3 car axes: +X nose, +Y right, +Z roof. Positive pitch lifts
// the nose, positive yaw turns right, positive roll dips the right wing.
inline Quat FromHalfAngles(float pitch, float yaw, float roll) {
    const float sP = std::sin(pitch), cP = std::cos(pitch);
    const float sY = std::sin(yaw), cY = std::cos(yaw);
    const float sR = std::sin(roll), cR = std::cos(roll);
    return Normalize({
        (cR*cP*cY) + (sR*sP*sY),
        (cR*sP*sY) - (sR*cP*cY),
        (-cR*sP*cY) - (sR*cP*sY),
        (cR*cP*sY) - (sR*sP*cY)
    });
}

inline Quat RotatorToQuat(UnrealRotator r) {
    constexpr float rotatorToHalfRad = Pi / 65536.0f;
    return FromHalfAngles(r.pitch * rotatorToHalfRad, r.yaw * rotatorToHalfRad,
                          r.roll * rotatorToHalfRad);
}

inline Quat FromEulerDeg(float pitch, float yaw, float roll) {
    constexpr float halfRad = Pi / 360.0f;
    return FromHalfAngles(pitch * halfRad, yaw * halfRad, roll * halfRad);
}

// Rotation and error functions take unit quaternions.
inline Vec3 RotateVec(Vec3 v, Quat q) {
    const Vec3 axis{q.x, q.y, q.z};
    const Vec3 t = Cross(axis, v) * 2;
    return v + t * q.w + Cross(axis, t);
}

inline Basis3 QuatBasis(Quat q) {
    return {RotateVec({1,0,0}, q), RotateVec({0,1,0}, q), RotateVec({0,0,1}, q)};
}

inline UnrealRotator QuatToRotator(Quat q) {
    // Keep the small horizontal components accurate close to either pole.
    const double w=q.w, x=q.x, y=q.y, z=q.z;
    const double norm = w*w+x*x+y*y+z*z;
    if (!(norm > 0) || !std::isfinite(norm)) return {};
    const double fx = w*w+x*x-y*y-z*z, fy = 2*(x*y+w*z);
    const double fz = 2*(x*z-w*y);
    const double hor_mag = std::hypot(fx, fy) / norm;
    const auto units = [](double angle) {
        return static_cast<int>(std::lround(angle * (32768.0 / Pi)));
    };
    if (hor_mag < 1e-6f) {
        // Yaw and roll are coupled. Preserve the right axis and set roll to zero.
        return {fz > 0 ? 16384 : -16384, units(std::atan2(2*(w*z-x*y), w*w-x*x+y*y-z*z)), 0};
    }
    return {units(std::asin(std::clamp(fz/norm, -1.0, 1.0))),
            units(std::atan2(fy, fx)), units(std::atan2(-2*(y*z+w*x), w*w-x*x-y*y+z*z))};
}

inline float AngularErrorRad(Quat a, Quat b) {
    return 2 * std::acos(std::min(1.0f, std::abs(Dot(a,b))));
}
inline float AxisErrorRad(Vec3 a, Vec3 b) {
    return std::acos(std::clamp(Dot(a,b), -1.0f, 1.0f));
}
inline float NoseErrorRad(Quat a, Quat b) {
    return AxisErrorRad(QuatBasis(a).forward, QuatBasis(b).forward);
}
inline float RoofErrorRad(Quat a, Quat b) {
    return AxisErrorRad(QuatBasis(a).up, QuatBasis(b).up);
}

} // namespace footy
