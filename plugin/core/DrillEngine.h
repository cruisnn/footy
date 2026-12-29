#pragma once

#include "MathTypes.h"
#include <cstdint>
#include <random>
#include <string>

namespace footy {

enum class DrillMode : uint8_t { CardinalMastery = 0, RecoverySnap = 1, DarFlow = 2, TimeAttack60s = 3 };
enum class DrillPhase : uint8_t { Inactive = 0, WaitingForInput = 1, Active = 2, RoundComplete = 3 };
enum class WireframeTone : uint8_t { Cyan = 0, Amber = 1, Emerald = 2 };

struct DrillConfig {
    Vec3 hoverLocation{0.0f, 0.0f, 700.0f};
    float toleranceDeg = 10.0f;
    float settledAngSpeedRad = 0.45f;
    float holdSeconds = 0.25f;
    float darMinSpinRad = 1.04719755f;
    float darMaxPitchYawSpeedRad = 0.85f;
    float timeAttackSeconds = 60.0f;
    uint32_t rngSeed = 0xF0071E5u;
};

struct CarTelemetry {
    Quat orientation;
    Vec3 angularVelocityWorld;
    float inputPitch{}, inputYaw{}, inputRoll{};
    bool inputBoost{};
    float dtSeconds{};
};

struct PhysicsCommand {
    bool pinHover = false;
    Vec3 hoverLocation{};
    bool applyStartPose = false;
    Quat startOrientation{};
    Vec3 startAngularVelocityWorld{};
};

struct DrillSnapshot {
    DrillMode mode{};
    DrillPhase phase{};
    const char* targetName = "";
    Quat targetOrientation;
    float errorDeg{}, noseErrorDeg{}, roofErrorDeg{};
    float holdProgress01{}, darSpinProgress01{};
    int hits{}, streak{}, bestStreak{};
    float avgLockMs{}, efficiencyPct{}, timeRemainingSec{};
    WireframeTone tone{};
    bool justLocked{};
};

class DrillEngine {
public:
    explicit DrillEngine(DrillConfig config = {}) : config_(config) {}
    void Start(DrillMode mode);
    void Deactivate();
    void Retry();
    void Skip();
    PhysicsCommand Step(CarTelemetry car);
    // targetName remains valid until the next target change.
    DrillSnapshot Snapshot() const;
    void SetTrainingOptions(float height, float toleranceDeg, float holdSeconds);

private:
    void SelectTarget();
    void BeginAttempt();
    void Measure();
    void RandomizeStart();
    void Lock();
    bool UpdateDar(const CarTelemetry& car, float dt);

    DrillConfig config_;
    DrillSnapshot state_;
    std::string name_;
    std::mt19937 rng_;
    uint32_t index_{};
    Quat current_, start_;
    Vec3 velocity_, startVelocity_;
    bool pendingPose_{};
    double remaining_{}, elapsed_{}, completed_{}, efficiencySum_{};
    double held_{}, spin_{}, path_{};
    float initialError_{};
    int direction_{};
};

} // namespace footy
