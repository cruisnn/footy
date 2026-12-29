#include "FootyPlugin.h"
#include "Wireframe.h"

#include <iomanip>
#include <sstream>

BAKKESMOD_PLUGIN(FootyPlugin, "Footy Aerial Trainer", "0.1.0", PLUGINTYPE_FREEPLAY)

namespace {
constexpr char InputEvent[] = "Function TAGame.Car_TA.SetVehicleInput";
constexpr unsigned char Permissions = PERMISSION_FREEPLAY | PERMISSION_OFFLINE;
constexpr float TickSeconds = 1.0f / 120.0f;
using Args = std::vector<std::string>;

Vector ToSdk(footy::Vec3 v) { return {v.x, v.y, v.z}; }
footy::Vec3 FromSdk(Vector v) { return {v.X, v.Y, v.Z}; }
footy::Quat FromSdk(Rotator r) { return footy::RotatorToQuat({r.Pitch, r.Yaw, r.Roll}); }

LinearColor Color(footy::WireframeTone tone) {
    switch (tone) {
    case footy::WireframeTone::Emerald: return {46, 232, 154, 255};
    case footy::WireframeTone::Amber: return {255, 184, 60, 255};
    default: return {53, 224, 255, 255};
    }
}

void DrawHud(CanvasWrapper& canvas, const footy::DrillSnapshot& s) {
    constexpr const char* modes[] = {"Cardinal Mastery", "Recovery Snap", "DAR Flow", "Time Attack"};
    std::ostringstream title, stats;
    title << "Footy  /  " << modes[static_cast<int>(s.mode)] << "  /  ";
    if (s.phase == footy::DrillPhase::RoundComplete) title << "Round complete";
    else title << s.targetName << "  " << std::lround(s.errorDeg) << " deg";
    if (s.mode == footy::DrillMode::TimeAttack60s)
        title << "  " << std::fixed << std::setprecision(1) << s.timeRemainingSec << "s";
    if (s.phase == footy::DrillPhase::WaitingForInput) {
        stats << "Pitch, yaw, roll or boost to start";
    } else {
        stats << s.hits << " hits   Streak " << s.streak << "   Best " << s.bestStreak
              << "   " << std::lround(s.avgLockMs) << " ms   " << std::lround(s.efficiencyPct) << "%";
    }
    canvas.SetColor(LinearColor{10, 19, 32, 215});
    canvas.SetPosition(Vector2F{24, 48});
    canvas.FillBox(Vector2F{440, 82});
    canvas.SetColor(Color(s.tone));
    canvas.SetPosition(Vector2F{36, 55});
    canvas.DrawString(title.str(), 1.f, 1.f);
    canvas.SetColor(LinearColor{240, 246, 255, 255});
    canvas.SetPosition(Vector2F{36, 81});
    canvas.DrawString(stats.str(), 0.9f, 0.9f);
    canvas.SetPosition(Vector2F{36, 110});
    canvas.DrawBox(Vector2F{416, 8});
    const float progress = s.mode == footy::DrillMode::DarFlow ? s.darSpinProgress01 : s.holdProgress01;
    canvas.SetColor(Color(s.tone));
    canvas.SetPosition(Vector2F{36, 110});
    canvas.FillBox(Vector2F{416 * progress, 8});
}
} // namespace

void FootyPlugin::onLoad() {
    // BM218 exposes permission flags only for notifiers. Consume bound CVars
    // exclusively behind the same runtime Freeplay check as the commands.
    auto setting = [this](const char* name, const char* value, const char* description,
                          float low, float high, auto binding, bool save = true) {
        cvarManager->registerCvar(name, value, description, true, true, low, true, high, save)
            .bindTo(binding);
    };
    setting("footy_enabled", "0", "Enable offline hover training", 0, 1, enabled_, false);
    setting("footy_mode", "0", "0 Cardinal, 1 Recovery, 2 DAR, 3 Time Attack", 0, 3, mode_);
    setting("footy_hover_height", "700", "Hover height (uu)", 200, 1800, height_);
    setting("footy_tolerance_deg", "10", "Target tolerance (degrees)", 1, 30, tolerance_);
    setting("footy_hold_ms", "250", "Settled hold (ms)", 50, 1000, holdMs_);
    setting("footy_wireframe_scale", "1.15", "Octane wireframe scale", 1, 2, scale_);
    setting("footy_show_hud", "1", "Show score and progress", 0, 1, hud_);
    setting("footy_hide_ball", "1", "Park the ball away from the car", 0, 1, hideBall_);

    cvarManager->registerNotifier("footy_toggle", [this](Args) {
        if (!IsSafeFreeplay()) { engine_.Deactivate(); return; }
        cvarManager->getCvar("footy_enabled").setValue(*enabled_ ? 0 : 1);
        engine_.Deactivate();
    }, "Toggle Footy", Permissions);
    cvarManager->registerNotifier("footy_retry", [this](Args) {
        if (CanTrain()) engine_.Retry();
    }, "Retry this target", Permissions);
    cvarManager->registerNotifier("footy_skip", [this](Args) {
        if (CanTrain()) engine_.Skip();
    }, "Skip this target", Permissions);
    cvarManager->registerNotifier("footy_reset_session", [this](Args) {
        if (CanTrain()) engine_.Deactivate(); // Restart from current settings on the next local tick.
    }, "Reset session and timer", Permissions);

    gameWrapper->HookEventWithCaller<CarWrapper>(InputEvent, [this](CarWrapper car, void* params, std::string) {
        Tick(car, params);
    });
    gameWrapper->RegisterDrawable([this](CanvasWrapper canvas) { Render(canvas); });
}

void FootyPlugin::onUnload() {
    engine_.Deactivate();
    if (gameWrapper) {
        gameWrapper->UnhookEvent(InputEvent);
        gameWrapper->UnregisterDrawables();
    }
    // BakkesMod owns and clears registered CVars and notifiers on unload.
}

bool FootyPlugin::IsSafeFreeplay() const {
    return gameWrapper && gameWrapper->IsInFreeplay() && !gameWrapper->IsInOnlineGame();
}

bool FootyPlugin::CanTrain() {
    if (IsSafeFreeplay() && *enabled_) return true;
    engine_.Deactivate();
    return false;
}

void FootyPlugin::Tick(CarWrapper car, void* params) {
    if (!CanTrain() || car.IsNull() || car.memory_address != gameWrapper->GetLocalCar().memory_address) return;
    const auto mode = static_cast<footy::DrillMode>(std::clamp(*mode_, 0, 3));
    engine_.SetTrainingOptions(*height_, *tolerance_, *holdMs_ / 1000.f);
    const auto state = engine_.Snapshot();
    if (state.phase == footy::DrillPhase::Inactive || mode != state.mode) engine_.Start(mode);
    else if (state.phase == footy::DrillPhase::RoundComplete) return;

    ControllerInput* ci = reinterpret_cast<ControllerInput*>(params);
    const ControllerInput input = ci ? *ci : car.GetInput();
    const RBState rb = car.GetRBState();
    const auto& q = rb.Quaternion;
    const footy::Quat raw{q.W, q.X, q.Y, q.Z};
    const auto orientation = std::abs(footy::Dot(raw, raw) - 1.f) < 0.05f
        ? footy::Normalize(raw) : FromSdk(car.GetRotation());
    const auto command = engine_.Step({orientation, FromSdk(car.GetAngularVelocity()),
        input.Pitch, input.Yaw, input.Roll, input.ActivateBoost || input.HoldingBoost, TickSeconds});

    if (command.pinHover) {
        car.SetLocation(ToSdk(command.hoverLocation));
        car.SetVelocity(Vector{0.f, 0.f, 0.f});
        car.SetbJumped(1);
        car.SetbDoubleJumped(1);
        if (*hideBall_) {
            auto server = gameWrapper->GetCurrentGameState();
            if (!server.IsNull()) {
                auto ball = server.GetBall();
                if (!ball.IsNull()) {
                    ball.SetLocation(Vector{0.f, 4200.f, 100.f});
                    ball.SetVelocity(Vector{0.f, 0.f, 0.f});
                }
            }
        }
    }
    if (command.applyStartPose) {
        const auto r = footy::QuatToRotator(command.startOrientation);
        car.SetRotation(Rotator{r.pitch, r.yaw, r.roll});
        car.SetAngularVelocity(ToSdk(command.startAngularVelocityWorld), false);
    }
}

void FootyPlugin::Render(CanvasWrapper canvas) {
    if (!CanTrain()) return;
    const auto state = engine_.Snapshot();
    if (state.phase == footy::DrillPhase::Inactive || gameWrapper->GetLocalCar().IsNull()) return;
    if (state.phase != footy::DrillPhase::RoundComplete) {
        auto camera = gameWrapper->GetCamera();
        if (!camera.IsNull()) {
            const auto eye = FromSdk(camera.GetLocation());
            const auto forward = footy::QuatBasis(FromSdk(camera.GetRotation())).forward;
            canvas.SetColor(Color(state.tone));
            for (const auto& line : footy::BuildWireframe({0,0,*height_}, state.targetOrientation, *scale_)) {
                footy::Vec3 a, b;
                if (!footy::ClipSegmentToCameraNearPlane(line.a, line.b, eye, forward, 5.f, a, b)) continue;
                const auto pA = canvas.ProjectF(ToSdk(a));
                const auto pB = canvas.ProjectF(ToSdk(b));
                if (std::isfinite(pA.X) && std::isfinite(pA.Y) && std::isfinite(pB.X) && std::isfinite(pB.Y))
                    canvas.DrawLine(pA, pB, line.thickness);
            }
        }
    }
    if (*hud_) DrawHud(canvas, state);
}
