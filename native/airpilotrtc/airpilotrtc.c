/* AirPilotRTC - modulo nativo de apoyo de AirPilot (3AiS Co.) */
#include <stddef.h>

__declspec(dllexport) const char* AirPilotRTC_Version(void) {
    return "1.0.0";
}

__declspec(dllexport) const char* AirPilotRTC_Info(void) {
    return "AirPilotRTC 1.0.0 - componente nativo de AirPilot (3AiS Co.)";
}
