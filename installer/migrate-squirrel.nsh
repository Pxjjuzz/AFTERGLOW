!macro customWelcomePage
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW AfterGlowShowWelcome
  !insertmacro MUI_PAGE_WELCOME
!macroend

!ifndef BUILD_UNINSTALLER
Function AfterGlowShowWelcome
  BringToFront
FunctionEnd
!endif

; Remove a previous Squirrel-based AfterGlowV2 install so the move to NSIS
; leaves a single entry in Installed apps. Squirrel keeps its uninstaller at
; %LOCALAPPDATA%\afterglowv2\Update.exe.
!macro customInit
  IfFileExists "$LOCALAPPDATA\afterglowv2\Update.exe" 0 afterglow_squirrel_gone
    ExecWait '"$LOCALAPPDATA\afterglowv2\Update.exe" --uninstall -s'
    RMDir /r "$LOCALAPPDATA\afterglowv2"
  afterglow_squirrel_gone:
!macroend
