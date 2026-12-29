#include "DrillEngine.h"
#include "Wireframe.h"
#include "Test.h"
#include <limits>

using namespace footy;

namespace {
bool Same(Vec3 a, Vec3 b) { return Length(a-b) < 0.0002f; }
bool Same(Quat a, Quat b) { return AngularErrorRad(a,b) < 0.001f; }

void TestMath() {
    const auto right = FromEulerDeg(0,0,90);
    CHECK(Same(QuatBasis(right).up, {0,1,0}));
    CHECK(Same(QuatBasis(right).right, {0,0,-1}));
    CHECK(Same(QuatBasis(FromEulerDeg(90,0,0)).forward, {0,0,1}));
    CHECK(Same(QuatBasis(FromEulerDeg(0,90,0)).forward, {0,1,0}));
    CHECK(Near(NoseErrorRad({}, right), 0));
    CHECK(Near(RoofErrorRad({}, right), Pi/2));
    CHECK(Near(AngularErrorRad({}, {-1,0,0,0}), 0));
    CHECK(Near(Normalize({2,0,0,0}).w, 1));
    CHECK(Same(RotatorToQuat({8192,-16384,4096}), FromEulerDeg(45,-90,22.5f)));
    for (int p : {-16384,-16383,-4000,0,9000,16383,16384}) {
        for (int y : {-32768,-21000,0,16000,32767}) {
            for (int r : {-15000,0,5000,20000}) {
                const auto q = RotatorToQuat({p,y,r});
                CHECK(Near(Dot(q,q), 1, 0.000001f));
                const auto back = QuatToRotator(q);
                CHECK(back.pitch == p);
                CHECK(Same(q, RotatorToQuat(back)));
            }
        }
    }
    // Finite difference of a positive UE3 roll, at a non-cardinal attitude.
    const auto basis = QuatBasis(RotatorToQuat({4200,9000,0}));
    const auto moved = QuatBasis(RotatorToQuat({4200,9000,10}));
    const auto derivative = (moved.up-basis.up) * (65536.f/(20*Pi));
    CHECK(Near(Dot(Cross(basis.up, derivative), basis.forward), -1, 0.001f));
}

CarTelemetry Input(float dt = 1.f/120) { return {{}, {}, 0,0,0,true,dt}; }

void TestCardinal() {
    DrillEngine engine;
    auto car = Input();
    CHECK(!engine.Step(car).pinHover);
    engine.Start(DrillMode::CardinalMastery);
    CHECK(engine.Step({}).pinHover);
    CHECK(engine.Snapshot().phase == DrillPhase::WaitingForInput);
    CHECK(engine.Step(car).applyStartPose);
    CHECK(engine.Snapshot().tone == WireframeTone::Cyan);
    car.orientation = FromEulerDeg(0,0,70);
    engine.Step(car);
    CHECK(engine.Snapshot().tone == WireframeTone::Amber);
    car.orientation = FromEulerDeg(0,0,90);
    for (int i=0; i<15; ++i) engine.Step(car);
    auto s = engine.Snapshot();
    CHECK(s.tone == WireframeTone::Emerald && Near(s.holdProgress01, 0.5f));
    CHECK(Near(s.noseErrorDeg, 0) && Near(s.roofErrorDeg, 0, 0.04f));
    car.angularVelocityWorld = {0,0.45f,0};
    engine.Step(car);
    CHECK(engine.Snapshot().holdProgress01 == 0);
    car.angularVelocityWorld = {};
    for (int i=0; i<29; ++i) engine.Step(car);
    CHECK(engine.Snapshot().hits == 0);
    engine.Step(car);
    s = engine.Snapshot();
    CHECK(s.justLocked && s.hits == 1 && s.streak == 1);
    CHECK(Near(s.avgLockMs, 400, 0.01f) && Near(s.efficiencyPct, 100, 0.1f));
    CHECK(std::string(s.targetName) == "Inverted");
    engine.Step(car);
    CHECK(!engine.Snapshot().justLocked);
    engine.Retry();
    CHECK(engine.Snapshot().streak == 0 && engine.Snapshot().bestStreak == 1);
    CHECK(Same(engine.Step(car).startOrientation, car.orientation));
    car.orientation = FromEulerDeg(0,0,-90);
    engine.Step(car);
    engine.Skip(); // Left Side is already aligned.
    CHECK(std::string(engine.Snapshot().targetName) == "Hood");
    CHECK(engine.Snapshot().hits == 1);
    engine.Deactivate();
    engine.Retry();
    engine.Skip();
    CHECK(engine.Snapshot().phase == DrillPhase::Inactive && !engine.Step(car).pinHover);

    engine.Start(DrillMode::CardinalMastery);
    engine.Step(car);
    for (float roll : {90,180,-90,0,-90,180,90,0,90}) {
        car.orientation = FromEulerDeg(0,0,roll);
        CHECK(Same(engine.Snapshot().targetOrientation, car.orientation));
        car.dtSeconds = 0.25f;
        engine.Step(car);
        CHECK(engine.Snapshot().justLocked);
    }
    CHECK(engine.Snapshot().streak == 9);
}

void TestRecovery() {
    DrillEngine a, b;
    a.Start(DrillMode::RecoverySnap);
    b.Start(DrillMode::RecoverySnap);
    const char* names[] = {"Nose Up","Hood","Reverse","Inverted","Right Side","Left Side"};
    const auto car = Input();
    const auto waiting = a.Step({});
    CHECK(waiting.applyStartPose && Same(waiting.startAngularVelocityWorld, {}));
    for (int i=0; i<120; ++i) {
        const auto cmd = a.Step(car), duplicate = b.Step(car);
        const auto s = a.Snapshot();
        CHECK(std::string(s.targetName) == names[i%6]);
        CHECK(cmd.applyStartPose && Same(cmd.startOrientation, duplicate.startOrientation));
        CHECK(Same(cmd.startAngularVelocityWorld, duplicate.startAngularVelocityWorld));
        CHECK(AngularErrorRad(cmd.startOrientation, s.targetOrientation) >= Pi/3);
        const float speed = Length(cmd.startAngularVelocityWorld);
        CHECK(speed >= 1.5f && speed <= 3.5f);
        CHECK(!a.Step(car).applyStartPose);
        a.Retry();
        const auto retry = a.Step(car);
        CHECK(retry.applyStartPose && Same(retry.startOrientation, cmd.startOrientation));
        CHECK(Same(retry.startAngularVelocityWorld, cmd.startAngularVelocityWorld));
        a.Skip();
        b.Skip();
    }
    auto aligned = Input(0.25f);
    a.Step(aligned);
    aligned.orientation = a.Snapshot().targetOrientation;
    CHECK(a.Step(aligned).applyStartPose);
    CHECK(a.Snapshot().justLocked && a.Snapshot().errorDeg >= 60);
}

void TestDar() {
    DrillEngine engine;
    engine.Start(DrillMode::DarFlow);
    CarTelemetry car = Input(0.1f);
    engine.Step(car);
    car.orientation = FromEulerDeg(0,0,90);
    car.inputRoll = 1;
    car.angularVelocityWorld = {5,0,0};
    engine.Step(car);
    CHECK(engine.Snapshot().darSpinProgress01 == 0);
    car.angularVelocityWorld.x = -5;
    engine.Step(car);
    CHECK(Near(engine.Snapshot().darSpinProgress01, 1.5f/Pi));
    car.inputRoll = 0.35f;
    engine.Step(car);
    CHECK(engine.Snapshot().darSpinProgress01 == 0);
    car.inputRoll = 1;
    engine.Step(car);
    engine.Step(car);
    CHECK(engine.Snapshot().hits == 0);
    car.inputRoll = -1;
    car.angularVelocityWorld = {5,0,0};
    engine.Step(car);
    CHECK(Near(engine.Snapshot().darSpinProgress01, 1.5f/Pi));
    car.angularVelocityWorld = {5,0.7f,0.7f};
    engine.Step(car);
    engine.Step(car);
    CHECK(engine.Snapshot().hits == 0 && engine.Snapshot().darSpinProgress01 == 1);
    car.angularVelocityWorld = {5,0,0};
    engine.Step(car);
    CHECK(engine.Snapshot().justLocked && engine.Snapshot().hits == 1);
    CHECK(Same(engine.Snapshot().targetOrientation, FromEulerDeg(0,0,180)));
    car.inputRoll = 1;
    for (int i=1; i<8; ++i) {
        const float k = static_cast<float>(i/2);
        car.orientation = FromEulerDeg(22*std::sin(k*2.1f), 22*std::sin(k*1.6f), ((i+1)%4)*90.f);
        CHECK(Same(car.orientation, engine.Snapshot().targetOrientation));
        car.angularVelocityWorld = QuatBasis(car.orientation).forward * -5;
        for (int j=0; j<3; ++j) engine.Step(car);
        CHECK(engine.Snapshot().hits == i+1);
    }
}

void TestTimeAttack() {
    DrillEngine engine;
    engine.Start(DrillMode::TimeAttack60s);
    for (int i=0; i<240; ++i) engine.Step({{}, {}, 0,0,0,false,1.f/120});
    CHECK(engine.Snapshot().timeRemainingSec == 60);
    auto car = Input();
    car.inputBoost = false;
    car.inputYaw = 0.5f;
    engine.Step(car);
    const float clock = engine.Snapshot().timeRemainingSec;
    CHECK(clock < 60 && clock > 59.99f);
    engine.Retry();
    CHECK(engine.Snapshot().timeRemainingSec == clock);
    engine.Step(car);
    const char* names[] = {"Right Side","Left Side","Nose Up","Inverted","Hood","Reverse",
                           "Left Side","Hood","Inverted","Nose Up","Right Side","Reverse"};
    car.dtSeconds = 0.25f;
    for (const char* name : names) {
        CHECK(std::string(engine.Snapshot().targetName) == name);
        car.orientation = engine.Snapshot().targetOrientation;
        engine.Step(car);
    }
    CHECK(engine.Snapshot().hits == 12);
    const auto before = engine.Snapshot().timeRemainingSec;
    engine.Skip();
    CHECK(engine.Snapshot().timeRemainingSec == before && engine.Snapshot().streak == 0);
    car.dtSeconds = 1.f/120;
    for (int i=362; i<7199; ++i) engine.Step(car);
    CHECK(engine.Snapshot().phase == DrillPhase::Active);
    CHECK(!engine.Step(car).pinHover);
    CHECK(engine.Snapshot().timeRemainingSec == 0);
    engine.Retry();
    engine.Skip();
    CHECK(engine.Snapshot().phase == DrillPhase::RoundComplete && !engine.Step(car).pinHover);
}

void TestGeometry() {
    const Vec3 origin{100,200,300};
    const auto lines = BuildWireframe(origin, {});
    int counts[4]{};
    for (const auto& line : lines) {
        ++counts[static_cast<int>(line.role)];
        CHECK(line.thickness > 0 && Length(line.b-line.a) > 0);
        if (line.role == SegmentRole::BoxEdge) {
            for (auto v : {line.a, line.b}) {
                const Vec3 p = (v-origin)*(1/1.15f) - Vec3{13.87566f,0,20.75499f};
                CHECK(Near(std::abs(p.x),118.0074f/2) && Near(std::abs(p.y),84.1994f/2));
                CHECK(Near(std::abs(p.z),36.1590f/2));
            }
        }
    }
    CHECK(counts[0]==12 && counts[1]==3 && counts[2]==4 && counts[3]==2);
    const auto rotated = BuildWireframe(origin, FromEulerDeg(0,90,0), 1);
    CHECK(Same(rotated[12].b-rotated[12].a, {0,42,0}));
    Vec3 a,b;
    const Vec3 front{9,10,6}, back{1,2,6}, eye{3,4,0}, forward{0,1,0};
    CHECK(!ClipSegmentToCameraNearPlane(back, eye, eye, forward, 2, a,b));
    CHECK(ClipSegmentToCameraNearPlane(front, back, eye, forward, 2, a,b));
    CHECK(Same(a,front) && Same(b,{5,6,6}));
    CHECK(ClipSegmentToCameraNearPlane(back, front, eye, forward, 2, a,b));
    CHECK(Same(b,front) && Same(a,{5,6,6}));
    CHECK(ClipSegmentToCameraNearPlane(a, front, eye, forward, 2, a,b));
    CHECK(!ClipSegmentToCameraNearPlane({0,std::numeric_limits<float>::quiet_NaN(),0},front,eye,forward,2,a,b));
}
} // namespace

int main() {
    TestMath();
    TestCardinal();
    TestRecovery();
    TestDar();
    TestTimeAttack();
    TestGeometry();
    std::cout << "footy_core_tests passed\n";
}
