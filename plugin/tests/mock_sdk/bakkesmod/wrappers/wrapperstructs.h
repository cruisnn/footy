#pragma once

#include <cstdint>

struct Vector { float X{}, Y{}, Z{}; };
struct Vector2F { float X{}, Y{}; };
struct LinearColor { float R{}, G{}, B{}, A{}; };
struct Rotator { int Pitch{}, Yaw{}, Roll{}; };
struct Quat {
    float X, Y, Z, W;
    Quat(float w=1, float x=0, float y=0, float z=0) : X(x), Y(y), Z(z), W(w) {}
};
struct ControllerInput {
    float Throttle{}, Steer{}, Pitch{}, Yaw{}, Roll{}, DodgeForward{}, DodgeStrafe{};
    unsigned long Handbrake:1, Jump:1, ActivateBoost:1, HoldingBoost:1, Jumped:1;
};
struct RBState {
    Quat Quaternion;
    Vector Location, LinearVelocity, AngularVelocity;
    float Time{};
    unsigned long bSleeping:1, bNewData:1;
};

struct MockActor {
    Vector location, velocity, angular;
    Rotator rotation;
    RBState rb{};
    ControllerInput input{};
    unsigned long jumped{}, doubleJumped{};
    bool additive{};
    int writes{}, rotations{}, inputReads{}, rotationReads{};
};

struct ActorWrapper {
    MockActor* data;
    std::uintptr_t memory_address;
    explicit ActorWrapper(MockActor* actor) : data(actor), memory_address(reinterpret_cast<std::uintptr_t>(actor)) {}
    bool IsNull() const { return !memory_address; }
    bool IsNull() { return !memory_address; }
    Vector GetLocation() { return data->location; }
    Rotator GetRotation() { ++data->rotationReads; return data->rotation; }
    void SetLocation(const Vector v) { data->location = v; ++data->writes; }
    void SetVelocity(const Vector v) { data->velocity = v; ++data->writes; }
    void SetRotation(const Rotator r) { data->rotation = r; ++data->rotations; ++data->writes; }
    Vector GetAngularVelocity() { return data->angular; }
    void SetAngularVelocity(const Vector v, bool addToCurrent) {
        data->angular = v;
        data->additive = addToCurrent;
        ++data->writes;
    }
};
