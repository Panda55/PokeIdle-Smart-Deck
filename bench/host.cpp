#include <windows.h>
#include <wrl.h>
#include <string>
#include <WebView2.h>
using namespace Microsoft::WRL;
HWND win;
ComPtr<ICoreWebView2Environment10> env;
ComPtr<ICoreWebView2Controller> controllers[4];
std::wstring url;
void check(HRESULT hr){if(FAILED(hr))ExitProcess(hr);}
void add(int i){
  if(i==4)return;
  ComPtr<ICoreWebView2ControllerOptions> options;
  check(env->CreateCoreWebView2ControllerOptions(&options));
  check(options->put_ProfileName((L"Bench"+std::to_wstring(i)).c_str()));
  check(env->CreateCoreWebView2ControllerWithOptions(win,options.Get(),
    Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>(
      [i](HRESULT hr,ICoreWebView2Controller* controller)->HRESULT{
        check(hr);controllers[i]=controller;
        LONG x=(i%2)*480,y=(i/2)*300;
        RECT bounds{x,y,x+480,y+300};
        check(controller->put_Bounds(bounds));
        ComPtr<ICoreWebView2> view;
        check(controller->get_CoreWebView2(&view));
        check(view->Navigate((url+std::to_wstring(i)).c_str()));
        add(i+1);return S_OK;
      }).Get()));
}
LRESULT CALLBACK proc(HWND w,UINT msg,WPARAM a,LPARAM b){
 if(msg==WM_SIZE){
  for(auto& c:controllers)if(c)c->put_IsVisible(a!=SIZE_MINIMIZED);
 }
 if(msg==WM_DESTROY){PostQuitMessage(0);return 0;}
 return DefWindowProc(w,msg,a,b);
}
int WINAPI wWinMain(HINSTANCE h,HINSTANCE,PWSTR,int){
 check(CoInitializeEx(nullptr,COINIT_APARTMENTTHREADED));
 SetProcessDPIAware();
 WNDCLASS wc{};wc.lpfnWndProc=proc;wc.hInstance=h;wc.lpszClassName=L"SDCompare";
 RegisterClass(&wc);
 win=CreateWindow(wc.lpszClassName,L"Smart Deck Lab",WS_POPUP|WS_VISIBLE,0,0,960,600,nullptr,nullptr,h,nullptr);
 if(!win)return 1;
 wchar_t folder[4096],base[512];
 if(!GetEnvironmentVariable(L"LAB_DIR",folder,4096)||!GetEnvironmentVariable(L"LAB_URL",base,512))return 2;
 url=base;
 check(CreateCoreWebView2EnvironmentWithOptions(nullptr,folder,nullptr,
  Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>(
    [](HRESULT hr,ICoreWebView2Environment* e)->HRESULT{
      check(hr);check(e->QueryInterface(IID_PPV_ARGS(&env)));add(0);return S_OK;
    }).Get()));
 MSG msg;
 while(GetMessage(&msg,nullptr,0,0)>0){TranslateMessage(&msg);DispatchMessage(&msg);}
 return 0;
}
