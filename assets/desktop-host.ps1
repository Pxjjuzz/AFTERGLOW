param([Int64]$WindowHandle, [int]$Left, [int]$Top, [int]$Width, [int]$Height)
$ErrorActionPreference = 'Stop'
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class DesktopHost {
  [DllImport("user32")] static extern IntPtr FindWindow(string cls,string name);
  [DllImport("user32")] static extern IntPtr FindWindowEx(IntPtr parent,IntPtr after,string cls,string name);
  [DllImport("user32")] static extern IntPtr SendMessageTimeout(IntPtr h,uint m,IntPtr w,IntPtr l,uint flags,uint ms,out IntPtr result);
  delegate bool Enumerate(IntPtr h,IntPtr p);
  [DllImport("user32")] static extern bool EnumWindows(Enumerate cb,IntPtr p);
  [DllImport("user32")] static extern IntPtr SetParent(IntPtr h,IntPtr p);
  [DllImport("user32")] static extern IntPtr GetParent(IntPtr h);
  [DllImport("user32")] static extern int GetWindowLong(IntPtr h,int i);
  [DllImport("user32")] static extern int SetWindowLong(IntPtr h,int i,int v);
  struct Point { public int x,y; }
  struct Rect { public int x,y,r,b; }
  [DllImport("user32")] static extern bool GetWindowRect(IntPtr h,out Rect r);
  [DllImport("user32")] static extern bool ScreenToClient(IntPtr h,ref Point p);
  [DllImport("user32")] static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int w,int height,uint flags);
  [DllImport("user32")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
  public static void Attach(IntPtr window,int left,int top,int width,int height) {
    SetThreadDpiAwarenessContext(new IntPtr(-4));
    IntPtr zero=IntPtr.Zero, prog=FindWindow("Progman",null), result;
    if(prog==zero) throw new Exception("Explorer desktop is unavailable.");
    SendMessageTimeout(prog,0x052c,new IntPtr(13),new IntPtr(1),2,1000,out result);
    IntPtr host=zero, after=zero, icons=FindWindowEx(prog,zero,"SHELLDLL_DefView",null);
    if(icons!=zero && FindWindowEx(prog,zero,"WorkerW",null)!=zero) {
      host=prog; after=icons;
    } else {
      EnumWindows(delegate(IntPtr h,IntPtr p) {
        if(FindWindowEx(h,zero,"SHELLDLL_DefView",null)!=zero)
          host=FindWindowEx(zero,h,"WorkerW",null);
        return host==zero;
      },zero);
    }
    if(host==zero) throw new Exception("Windows did not expose a desktop wallpaper layer.");
    Rect bounds;
    if(!GetWindowRect(window,out bounds)) throw new Exception("Output window closed.");
    Point origin=new Point {x=left,y=top};
    ScreenToClient(host,ref origin);
    SetWindowLong(window,-16,(GetWindowLong(window,-16)&0x7fffffff)|0x40000000);
    SetParent(window,host);
    if(GetParent(window)!=host || !SetWindowPos(window,after,origin.x,origin.y,width,height,0x30))
      throw new Exception("Windows declined desktop attachment.");
  }
}
'@
[DesktopHost]::Attach([IntPtr]$WindowHandle,$Left,$Top,$Width,$Height)
