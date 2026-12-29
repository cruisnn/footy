#pragma once
#include "../wrapperstructs.h"

struct CarWrapper : ActorWrapper {
    using ActorWrapper::ActorWrapper;
    ControllerInput GetInput() { ++data->inputReads; return data->input; }
    RBState GetRBState() { return data->rb; }
    void SetbJumped(unsigned long v) { data->jumped = v; ++data->writes; }
    void SetbDoubleJumped(unsigned long v) { data->doubleJumped = v; ++data->writes; }
};
