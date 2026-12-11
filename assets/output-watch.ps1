param([Int64]$Handle, [int]$Owner, [bool]$Wallpaper)
$ErrorActionPreference = 'Stop'
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class OutputWatch {
  [DllImport("user32")] public static extern IntPtr GetParent(IntPtr h);
  [DllImport("user32")] public static extern bool IsWindow(IntPtr h);
  struct Rect { public int left,top,right,bottom; }
  [StructLayout(LayoutKind.Sequential)] struct Monitor { public int size; public Rect bounds,work; public int flags; }
  [DllImport("user32")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32")] static extern IntPtr GetShellWindow();
  [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr h,out int pid);
  [DllImport("user32")] static extern IntPtr MonitorFromWindow(IntPtr h,uint flags);
  [DllImport("user32")] static extern bool GetMonitorInfo(IntPtr h,ref Monitor info);
  [DllImport("user32")] static extern bool GetWindowRect(IntPtr h,out Rect bounds);
  [DllImport("user32")] static extern int GetClassName(IntPtr h,System.Text.StringBuilder name,int size);
  public static bool Fullscreen(IntPtr output,int owner) {
    IntPtr fg=GetForegroundWindow();
    if(fg==IntPtr.Zero || fg==GetShellWindow() || fg==output) return false;
    int pid; GetWindowThreadProcessId(fg,out pid);
    if(pid==owner) return false;
    var name=new System.Text.StringBuilder(64); GetClassName(fg,name,64);
    if(name.ToString()=="WorkerW" || name.ToString()=="Progman") return false;
    IntPtr mon=MonitorFromWindow(output,2);
    if(MonitorFromWindow(fg,2)!=mon) return false;
    var info=new Monitor(); info.size=Marshal.SizeOf(info);
    Rect r;
    return GetMonitorInfo(mon,ref info) && GetWindowRect(fg,out r)
      && r.left<=info.bounds.left && r.top<=info.bounds.top && r.right>=info.bounds.right && r.bottom>=info.bounds.bottom;
  }
}
'@
$ownerProcess = [Diagnostics.Process]::GetProcessById($Owner)
$outputHandle = [IntPtr]$Handle
$parentHandle = [OutputWatch]::GetParent($outputHandle)
$lastState = ''
while (-not $ownerProcess.HasExited) {
  if (-not [OutputWatch]::IsWindow($outputHandle) -or ($Wallpaper -and ($parentHandle -eq [IntPtr]::Zero -or [OutputWatch]::GetParent($outputHandle) -ne $parentHandle))) {
    [Console]::WriteLine('detached')
    break
  }
  $state = if ([OutputWatch]::Fullscreen($outputHandle,$Owner)) { 'fullscreen' } else { 'desktop' }
  if ($state -ne $lastState) { [Console]::WriteLine($state); $lastState = $state }
  Start-Sleep -Milliseconds 1200
}
