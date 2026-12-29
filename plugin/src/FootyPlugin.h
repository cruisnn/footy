#pragma once

#include "DrillEngine.h"
#include "bakkesmod/plugin/bakkesmodplugin.h"
#include "bakkesmod/wrappers/canvaswrapper.h"
#include "bakkesmod/wrappers/GameObject/CarWrapper.h"
#include "bakkesmod/wrappers/GameObject/CameraWrapper.h"
#include "bakkesmod/wrappers/GameObject/BallWrapper.h"
#include "bakkesmod/wrappers/GameEvent/ServerWrapper.h"

class FootyPlugin final : public BakkesMod::Plugin::BakkesModPlugin {
public:
    void onLoad() override;
    void onUnload() override;

private:
    bool IsSafeFreeplay() const;
    bool CanTrain();
    void Tick(CarWrapper car, void* params);
    void Render(CanvasWrapper canvas);

    footy::DrillEngine engine_;
    std::shared_ptr<bool> enabled_ = std::make_shared<bool>(false);
    std::shared_ptr<int> mode_ = std::make_shared<int>(0);
    std::shared_ptr<float> height_ = std::make_shared<float>(700);
    std::shared_ptr<float> tolerance_ = std::make_shared<float>(10);
    std::shared_ptr<float> holdMs_ = std::make_shared<float>(250);
    std::shared_ptr<float> scale_ = std::make_shared<float>(1.15f);
    std::shared_ptr<bool> hud_ = std::make_shared<bool>(true);
    std::shared_ptr<bool> hideBall_ = std::make_shared<bool>(true);
};
