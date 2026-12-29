#pragma once
#include "../wrappers/GameEvent/ServerWrapper.h"
#include "../wrappers/GameObject/CameraWrapper.h"
#include "../wrappers/GameObject/CarWrapper.h"
#include "../wrappers/canvaswrapper.h"
#include <algorithm>
#include <functional>
#include <map>
#include <memory>

enum { PLUGINTYPE_FREEPLAY = 1, PERMISSION_FREEPLAY = 4, PERMISSION_OFFLINE = 128 };
#define BAKKESMOD_PLUGIN(type, name, version, flags) static_assert(flags == PLUGINTYPE_FREEPLAY);

struct MockCvar {
    float value{}, low{}, high{};
    std::function<void(float)> update;
};

struct CVarWrapper {
    MockCvar* var;
    void setValue(float value) {
        var->value = std::clamp(value, var->low, var->high);
        if (var->update) var->update(var->value);
    }
    void setValue(int value) { setValue(static_cast<float>(value)); }
    template<class T> void bind(std::shared_ptr<T> ptr) {
        var->update = [ptr](float value) { *ptr = static_cast<T>(value); };
        var->update(var->value);
    }
    void bindTo(std::shared_ptr<bool> ptr) { bind(ptr); }
    void bindTo(std::shared_ptr<int> ptr) { bind(ptr); }
    void bindTo(std::shared_ptr<float> ptr) { bind(ptr); }
};

struct CVarManagerWrapper {
    using Callback = std::function<void(std::vector<std::string>)>;
    std::map<std::string, MockCvar> vars;
    std::map<std::string, Callback> commands;
    std::map<std::string, unsigned char> permissions;
    CVarWrapper registerCvar(std::string key, std::string value, std::string = "", bool = true,
                             bool = false, float low = 0, bool = false, float high = 0, bool = true) {
        vars[key] = {std::stof(value), low, high, {}};
        return getCvar(key);
    }
    CVarWrapper getCvar(std::string key) { return {&vars.at(key)}; }
    void registerNotifier(std::string key, Callback callback, std::string, unsigned char flags) {
        commands[key] = callback;
        permissions[key] = flags;
    }
};

struct GameWrapper {
    bool freeplay{}, online{};
    MockActor car, camera, server, ball;
    MockActor* local = &car;
    CameraWrapper view{&camera};
    ServerWrapper game{&server, &ball};
    std::string hook;
    std::function<void(CarWrapper, void*, std::string)> input;
    std::function<void(CanvasWrapper)> draw;

    bool IsInFreeplay() { return freeplay; }
    bool IsInOnlineGame() { return online; }
    ServerWrapper GetCurrentGameState() { return game; }
    CameraWrapper GetCamera() { return view; }
    CarWrapper GetLocalCar() { return CarWrapper(local); }
    template<class T>
    void HookEventWithCaller(std::string event, std::function<void(T, void*, std::string)> callback) {
        hook = event;
        input = callback;
    }
    void UnhookEvent(std::string event) { if (hook == event) input = {}; }
    void RegisterDrawable(std::function<void(CanvasWrapper)> callback) { draw = callback; }
    void UnregisterDrawables() { draw = {}; }
};

namespace BakkesMod::Plugin {
struct BakkesModPlugin {
    std::shared_ptr<CVarManagerWrapper> cvarManager = std::make_shared<CVarManagerWrapper>();
    std::shared_ptr<GameWrapper> gameWrapper = std::make_shared<GameWrapper>();
    virtual void onLoad() {}
    virtual void onUnload() {}
};
}
