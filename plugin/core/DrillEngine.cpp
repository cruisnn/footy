#include "DrillEngine.h"

namespace footy {
namespace {
constexpr int Cardinal[] = {1,2,3,0,3,2,1,0};
constexpr int Recovery[] = {4,0,5,2,1,3};
constexpr int Attack[] = {1,3,4,2,0,5,3,0,2,4,1,5};
constexpr const char* Names[] = {"Hood", "Right Side", "Inverted", "Left Side", "Nose Up", "Reverse"};
const Quat Targets[] = {
    {}, FromEulerDeg(0,0,90), FromEulerDeg(0,0,180), FromEulerDeg(0,0,-90),
    FromEulerDeg(90,0,0), FromEulerDeg(0,180,0)
};

float Progress(double value, float goal) {
    return goal > 0 ? static_cast<float>(std::min(1.0, value / goal)) : 1.0f;
}
} // namespace

void DrillEngine::SetTrainingOptions(float height, float toleranceDeg, float holdSeconds) {
    config_.hoverLocation.z = height;
    config_.toleranceDeg = toleranceDeg;
    config_.holdSeconds = holdSeconds;
}

DrillSnapshot DrillEngine::Snapshot() const {
    auto snapshot = state_;
    snapshot.targetName = name_.c_str();
    return snapshot;
}

void DrillEngine::Start(DrillMode mode) {
    state_ = {};
    state_.mode = mode;
    state_.phase = DrillPhase::WaitingForInput;
    remaining_ = mode == DrillMode::TimeAttack60s ? config_.timeAttackSeconds : 0;
    state_.timeRemainingSec = static_cast<float>(remaining_);
    completed_ = efficiencySum_ = 0;
    index_ = 0;
    rng_.seed(config_.rngSeed);
    current_ = {};
    velocity_ = {};
    pendingPose_ = true;
    SelectTarget();
}

void DrillEngine::Deactivate() {
    state_ = {};
    name_.clear();
    pendingPose_ = false;
}

void DrillEngine::RandomizeStart() {
    // Use the high 24 bits for reproducible [0,1) samples across standard libraries.
    auto sample = [this] { return static_cast<float>(rng_() >> 8) / 16777216.0f; };
    do {
        const float u = sample(), a = 2*Pi*sample(), b = 2*Pi*sample();
        const float r = std::sqrt(1-u), s = std::sqrt(u);
        current_ = Normalize({s*std::cos(b), r*std::sin(a), r*std::cos(a), s*std::sin(b)});
    } while (AngularErrorRad(current_, state_.targetOrientation) < Pi/3);
    const float z = 2*sample()-1, angle = 2*Pi*sample();
    const float radius = std::sqrt(1-z*z);
    velocity_ = Vec3{radius*std::cos(angle), radius*std::sin(angle), z} * (1.5f + 2*sample());
    pendingPose_ = true;
}

void DrillEngine::SelectTarget() {
    int id = 0;
    switch (state_.mode) {
    case DrillMode::CardinalMastery: id = Cardinal[index_ % std::size(Cardinal)]; break;
    case DrillMode::RecoverySnap: id = Recovery[index_ % std::size(Recovery)]; break;
    case DrillMode::TimeAttack60s: id = Attack[index_ % std::size(Attack)]; break;
    case DrillMode::DarFlow: id = (index_ + 1) % 4; break;
    }
    name_ = Names[id];
    state_.targetOrientation = Targets[id];
    if (state_.mode == DrillMode::RecoverySnap) {
        RandomizeStart();
    } else if (state_.mode == DrillMode::DarFlow && index_ >= 2) {
        const float k = static_cast<float>(index_ / 2);
        state_.targetOrientation = FromEulerDeg(22*std::sin(k*2.1f), 22*std::sin(k*1.6f), id*90.0f);
        name_ = "Gate " + std::to_string(index_ + 1);
    }
    start_ = current_;
    startVelocity_ = velocity_;
    BeginAttempt();
}

void DrillEngine::BeginAttempt() {
    elapsed_ = held_ = path_ = spin_ = 0;
    direction_ = 0;
    state_.holdProgress01 = state_.darSpinProgress01 = 0;
    state_.justLocked = false;
    initialError_ = AngularErrorRad(current_, state_.targetOrientation);
    Measure();
}

void DrillEngine::Retry() {
    if (state_.phase == DrillPhase::Inactive || state_.phase == DrillPhase::RoundComplete) return;
    state_.streak = 0;
    current_ = start_;
    velocity_ = startVelocity_;
    pendingPose_ = true;
    BeginAttempt();
}

void DrillEngine::Skip() {
    if (state_.phase == DrillPhase::Inactive || state_.phase == DrillPhase::RoundComplete) return;
    state_.streak = 0;
    ++index_;
    SelectTarget();
    // Adjacent gates are farther apart than twice the maximum selectable tolerance.
    if (state_.errorDeg < config_.toleranceDeg) {
        ++index_;
        SelectTarget();
    }
}

void DrillEngine::Measure() {
    const auto target = state_.targetOrientation;
    state_.errorDeg = AngularErrorRad(current_, target) * DegPerRad;
    state_.noseErrorDeg = NoseErrorRad(current_, target) * DegPerRad;
    state_.roofErrorDeg = RoofErrorRad(current_, target) * DegPerRad;
    state_.tone = state_.errorDeg < config_.toleranceDeg ? WireframeTone::Emerald :
                  state_.errorDeg < 3*config_.toleranceDeg ? WireframeTone::Amber : WireframeTone::Cyan;
}

bool DrillEngine::UpdateDar(const CarTelemetry& car, float dt) {
    const int sign = car.inputRoll > 0.35f ? 1 : car.inputRoll < -0.35f ? -1 : 0;
    const auto axes = QuatBasis(current_);
    // q(+roll) = (cos(r/2), -sin(r/2), 0, 0). Air Roll Right therefore
    // has negative world angular velocity projected onto the local forward axis.
    const float rate = -sign * Dot(velocity_, axes.forward);
    if (!sign || sign != direction_ || rate <= 0) spin_ = 0;
    direction_ = sign;
    spin_ += std::max(0.0f, rate) * dt;
    state_.darSpinProgress01 = Progress(spin_, config_.darMinSpinRad);
    const float offAxis = std::hypot(Dot(velocity_, axes.right), Dot(velocity_, axes.up));
    return spin_ >= config_.darMinSpinRad && state_.errorDeg < config_.toleranceDeg &&
           offAxis < config_.darMaxPitchYawSpeedRad;
}

void DrillEngine::Lock() {
    ++state_.hits;
    state_.bestStreak = std::max(state_.bestStreak, ++state_.streak);
    completed_ += elapsed_;
    efficiencySum_ += std::min(1.0, initialError_ / std::max(1e-8, path_ + state_.errorDeg/DegPerRad));
    state_.avgLockMs = static_cast<float>(1000 * completed_ / state_.hits);
    state_.efficiencyPct = static_cast<float>(100 * efficiencySum_ / state_.hits);
    ++index_;
    SelectTarget();
    state_.justLocked = true;
}

PhysicsCommand DrillEngine::Step(CarTelemetry car) {
    state_.justLocked = false;
    if (state_.phase == DrillPhase::Inactive || state_.phase == DrillPhase::RoundComplete) return {};

    PhysicsCommand command;
    command.pinHover = true;
    command.hoverLocation = config_.hoverLocation;
    if (state_.phase == DrillPhase::WaitingForInput) {
        if (!(car.inputPitch || car.inputYaw || car.inputRoll || car.inputBoost)) {
            // Keep the randomized tumble at its starting pose until the first input.
            command.applyStartPose = true;
            command.startOrientation = start_;
            return command;
        }
        state_.phase = DrillPhase::Active;
    }

    const bool timed = state_.mode == DrillMode::TimeAttack60s;
    const double dt = std::isfinite(car.dtSeconds) ? std::max(0.0f, car.dtSeconds) : 0;
    const double step = timed ? std::min(remaining_, dt) : dt;
    elapsed_ += step;
    // A pending teleport invalidates this tick's pre-teleport telemetry.
    if (!pendingPose_ && step > 0) {
        const auto next = Normalize(car.orientation);
        path_ += AngularErrorRad(current_, next);
        current_ = next;
        velocity_ = car.angularVelocityWorld;
        Measure();
        if (state_.mode == DrillMode::DarFlow) {
            if (UpdateDar(car, static_cast<float>(step))) Lock();
        } else {
            const bool settled = state_.errorDeg < config_.toleranceDeg &&
                                 Length(velocity_) < config_.settledAngSpeedRad;
            held_ = settled ? held_ + step : 0;
            state_.holdProgress01 = settled ? Progress(held_, config_.holdSeconds) : 0;
            if (settled && held_ >= config_.holdSeconds) Lock();
        }
    }
    if (timed) {
        remaining_ -= step;
        state_.timeRemainingSec = static_cast<float>(remaining_);
        if (remaining_ <= 0) {
            state_.phase = DrillPhase::RoundComplete;
            return {};
        }
    }
    if (pendingPose_) {
        command.applyStartPose = true;
        command.startOrientation = start_;
        command.startAngularVelocityWorld = startVelocity_;
        pendingPose_ = false;
    }
    return command;
}
} // namespace footy
