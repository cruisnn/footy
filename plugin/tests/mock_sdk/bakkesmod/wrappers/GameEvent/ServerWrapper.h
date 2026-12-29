#pragma once
#include "../GameObject/BallWrapper.h"

struct ServerWrapper : ActorWrapper {
    BallWrapper ball;
    ServerWrapper(MockActor* actor, MockActor* ballData) : ActorWrapper(actor), ball(ballData) {}
    BallWrapper GetBall() { return ball; }
};
