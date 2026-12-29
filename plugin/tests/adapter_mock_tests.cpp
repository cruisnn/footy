#include "FootyPlugin.h"
#include "Test.h"

namespace {
bool Zero(Vector v) { return !v.X && !v.Y && !v.Z; }
bool Blank(const MockFrame& frame) {
    return frame.projected.empty() && frame.colors.empty() && frame.strings.empty() &&
           frame.fills.empty() && !frame.positions && !frame.lines && !frame.boxes;
}

struct Fixture {
    FootyPlugin plugin;
    GameWrapper& game = *plugin.gameWrapper;
    CVarManagerWrapper& console = *plugin.cvarManager;
    MockActor& car = game.car;
    MockActor& ball = game.ball;

    Fixture() {
        game.freeplay = true;
        game.camera.location = {-300,0,700};
        plugin.onLoad();
    }
    void command(const std::string& name) { console.commands.at(name)({name}); }
    void tick(ControllerInput* input = nullptr) { game.input(game.GetLocalCar(), input, game.hook); }
    MockFrame draw() {
        MockFrame frame;
        game.draw(CanvasWrapper{&frame});
        return frame;
    }
    void enable() { command("footy_toggle"); tick(); }
};

void TestFence() {
    Fixture f;
    CHECK(f.game.hook == "Function TAGame.Car_TA.SetVehicleInput");
    CHECK(f.console.vars.size() == 8 && f.console.commands.size() == 4);
    for (const auto& entry : f.console.permissions)
        CHECK(entry.second == (PERMISSION_FREEPLAY | PERMISSION_OFFLINE));
    f.tick();
    CHECK(Blank(f.draw()) && !f.car.writes && !f.ball.writes);
    f.enable();
    CHECK(!Blank(f.draw()));
    const int writes = f.car.writes + f.ball.writes;
    f.game.online = true;
    CHECK(Blank(f.draw()));
    f.game.online = false;
    CHECK(Blank(f.draw())); // The unsafe render deactivated the engine.
    f.game.online = true;
    f.tick();
    f.command("footy_toggle");
    CHECK(f.console.vars.at("footy_enabled").value == 1);
    f.game.online = false;
    f.game.freeplay = false;
    f.tick();
    CHECK(Blank(f.draw()) && writes == f.car.writes + f.ball.writes);
    f.game.freeplay = true;
    MockActor bot;
    f.game.input(CarWrapper(&bot), nullptr, f.game.hook);
    CHECK(!bot.writes && f.car.writes + f.ball.writes == writes);
    f.game.local = nullptr;
    f.tick();
    CHECK(Blank(f.draw()));
    f.game.local = &f.car;
    f.tick();
    CHECK(!Blank(f.draw()));
    f.game.online = true;
    f.tick();
    f.game.online = false;
    CHECK(Blank(f.draw())); // Unsafe tick alone also invalidates the session.
    const auto saved = f.plugin.gameWrapper;
    f.plugin.gameWrapper.reset();
    f.tick();
    CHECK(Blank(f.draw()));
    f.plugin.gameWrapper = saved;
    f.plugin.onUnload();
    CHECK(!f.game.draw && !f.game.input);
}

void TestHoverAndHud() {
    Fixture f;
    f.car.velocity = f.ball.velocity = {1,2,3};
    f.enable();
    CHECK(f.car.location.Z == 700 && Zero(f.car.velocity));
    CHECK(f.car.jumped && f.car.doubleJumped);
    CHECK(f.ball.location.X == 0 && f.ball.location.Y == 4200 && f.ball.location.Z == 100);
    CHECK(Zero(f.ball.velocity));
    auto frame = f.draw();
    CHECK(frame.lines == 21 && frame.projected.size() == 42);
    CHECK(frame.boxes == 1 && frame.fills.size() == 2 && frame.strings.size() == 2);
    CHECK(frame.strings[1].find("to start") != std::string::npos);
    CHECK(frame.colors.front().B == 255);
    f.console.getCvar("footy_hover_height").setValue(800);
    f.console.getCvar("footy_hide_ball").setValue(0);
    f.console.getCvar("footy_hold_ms").setValue(100);
    const int parked = f.ball.writes;
    ControllerInput input{};
    input.ActivateBoost = 1;
    const auto reads = f.car.inputReads;
    f.tick(&input);
    CHECK(f.car.inputReads == reads && f.car.location.Z == 800 && parked == f.ball.writes);
    CHECK(f.draw().strings[1].find("0 hits") != std::string::npos);
    f.car.rb.Quaternion = Quat{0.707107f,-0.707107f,0,0};
    for (int i=0; i<6; ++i) f.tick();
    frame = f.draw();
    CHECK(!f.car.rotationReads && f.car.inputReads == reads+6);
    CHECK(frame.colors.front().G == 232 && Near(frame.fills.back().X, 208));
    f.car.rb.Quaternion = Quat{0,0,0,0};
    f.car.rotation = {0,0,16384};
    for (int i=0; i<6; ++i) f.tick();
    CHECK(f.car.rotationReads == 6);
    frame = f.draw();
    CHECK(frame.strings[0].find("Inverted") != std::string::npos);
    CHECK(frame.strings[1].find("1 hits") != std::string::npos);
    f.command("footy_skip");
    CHECK(f.draw().strings[0].find("Left Side") != std::string::npos);
    f.command("footy_retry");
    f.tick();
    CHECK(f.car.rotation.Roll == 16384);
    f.command("footy_reset_session");
    f.tick();
    CHECK(f.draw().strings[1].find("to start") != std::string::npos);
    f.command("footy_toggle");
    const int writes = f.car.writes;
    f.tick();
    CHECK(Blank(f.draw()) && f.car.writes == writes);
}

void TestCameraAndBall() {
    Fixture f;
    f.game.game = ServerWrapper(nullptr, nullptr);
    f.enable();
    f.game.game = ServerWrapper(&f.game.server, nullptr);
    f.tick();
    CHECK(f.ball.writes == 0);
    f.console.getCvar("footy_show_hud").setValue(0);
    const auto unscaled = f.draw();
    CHECK(unscaled.strings.empty() && unscaled.lines == 21);
    f.console.getCvar("footy_wireframe_scale").setValue(2);
    CHECK(f.draw().projected.front().X < unscaled.projected.front().X);
    f.game.camera.location.X = 0;
    const auto clipped = f.draw();
    CHECK(clipped.lines > 0 && clipped.lines < 21);
    for (const auto& v : clipped.projected) CHECK(v.X >= 4.999f);
    f.game.camera.location.X = 500;
    CHECK(f.draw().projected.empty());
    f.game.view = CameraWrapper(nullptr);
    CHECK(Blank(f.draw()));
}

void TestModeChanges() {
    Fixture f;
    f.enable();
    f.console.getCvar("footy_mode").setValue(1);
    f.car.input.Pitch = 1;
    f.tick();
    const auto pose = f.car.rotation;
    const auto v = f.car.angular;
    const float speed = std::sqrt(v.X*v.X + v.Y*v.Y + v.Z*v.Z);
    CHECK(speed >= 1.5f && speed <= 3.5f && !f.car.additive);
    CHECK(f.draw().strings[0].find("Nose Up") != std::string::npos);
    f.command("footy_retry");
    f.tick();
    CHECK(f.car.rotation.Pitch == pose.Pitch && f.car.angular.X == v.X);
    f.console.getCvar("footy_mode").setValue(2);
    f.car.input.Roll = 1;
    f.tick();
    f.car.angular = {-5,0,0};
    f.car.rb.Quaternion = Quat{0.707107f,-0.707107f,0,0};
    for (int i=0; i<26; ++i) f.tick();
    CHECK(f.draw().strings[0].find("Inverted") != std::string::npos);
    f.console.getCvar("footy_mode").setValue(3);
    for (int i=0; i<7200; ++i) f.tick();
    const auto frame = f.draw();
    CHECK(frame.strings[0].find("Round complete") != std::string::npos && !frame.lines);
    const int writes = f.car.writes + f.ball.writes;
    f.tick();
    CHECK(f.car.writes + f.ball.writes == writes);
}
} // namespace

int main() {
    TestFence();
    TestHoverAndHud();
    TestCameraAndBall();
    TestModeChanges();
    std::cout << "adapter_mock_tests passed\n";
}
