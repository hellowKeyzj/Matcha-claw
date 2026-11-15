; MatchaClaw Custom NSIS Installer/Uninstaller Script
;
; Install: enables long paths, adds resources\cli to user PATH for bundled CLIs.
; Uninstall: removes the PATH entry and optionally deletes user data.

!include "LogicLib.nsh"

!ifndef nsProcess::FindProcess
  !include "nsProcess.nsh"
!endif

Var /GLOBAL matchaclawRollbackDir

!macro customHeader
  ; Show install details by default so users can see what stage is running.
  ShowInstDetails show
  ShowUninstDetails show

  !ifndef BUILD_UNINSTALLER
    ; Defer UAC macro expansion until electron-builder registers the plugin path.
    ; $0/$1 are the action/root; $2/$3 return the exit code/root.
    Function MatchaClawStorageSetup
      ${if} ${UAC_IsInnerInstance}
        !insertmacro UAC_AsUser_Call Function MatchaClawStorageSetupAsUser ${UAC_SYNCREGISTERS}|${UAC_SYNCINSTDIR}
      ${else}
        Call MatchaClawStorageSetupAsUser
      ${endIf}
    FunctionEnd
  !endif
!macroend

!ifndef BUILD_UNINSTALLER
!include "UAC.nsh"
!include "nsDialogs.nsh"
!include "StrFunc.nsh"
${StrStr}

Var matchaclawStorageRoot
Var matchaclawStorageInput
Var matchaclawStorageDialog

!macro matchaclawStorageEnglish LANGUAGE_ID
LangString matchaclawStorageTitle ${LANGUAGE_ID} "MatchaClaw data folder"
LangString matchaclawStorageSubtitle ${LANGUAGE_ID} "Choose where MatchaClaw stores your data."
LangString matchaclawStorageHelp ${LANGUAGE_ID} "Choose an empty folder outside the application installation folder."
LangString matchaclawStorageLabel ${LANGUAGE_ID} "&Data folder:"
LangString matchaclawStorageBrowse ${LANGUAGE_ID} "&Browse..."
LangString matchaclawStorageError ${LANGUAGE_ID} "Unable to prepare the data folder. Check the folder, drive, permissions and storage.json. Existing data has not been reset."
!macroend
!insertmacro matchaclawStorageEnglish 1033
; Other installer languages use English, matching electron-builder's message fallback.
!insertmacro matchaclawStorageEnglish 1031
!insertmacro matchaclawStorageEnglish 1036
!insertmacro matchaclawStorageEnglish 3082
!insertmacro matchaclawStorageEnglish 1028
!insertmacro matchaclawStorageEnglish 1042
!insertmacro matchaclawStorageEnglish 1040
!insertmacro matchaclawStorageEnglish 1043
!insertmacro matchaclawStorageEnglish 1030
!insertmacro matchaclawStorageEnglish 1053
!insertmacro matchaclawStorageEnglish 1044
!insertmacro matchaclawStorageEnglish 1035
!insertmacro matchaclawStorageEnglish 2070
!insertmacro matchaclawStorageEnglish 1046
!insertmacro matchaclawStorageEnglish 1045
!insertmacro matchaclawStorageEnglish 1058
!insertmacro matchaclawStorageEnglish 1029
!insertmacro matchaclawStorageEnglish 1051
!insertmacro matchaclawStorageEnglish 1038
!insertmacro matchaclawStorageEnglish 1025
!insertmacro matchaclawStorageEnglish 1055
!insertmacro matchaclawStorageEnglish 1054
!insertmacro matchaclawStorageEnglish 1066
LangString matchaclawStorageTitle 2052 "MatchaClaw 数据目录"
LangString matchaclawStorageSubtitle 2052 "选择 MatchaClaw 存储数据的位置。"
LangString matchaclawStorageHelp 2052 "请选择应用安装目录以外的空目录。"
LangString matchaclawStorageLabel 2052 "数据目录(&D)："
LangString matchaclawStorageBrowse 2052 "浏览(&B)..."
LangString matchaclawStorageError 2052 "无法准备数据目录。请检查目录、磁盘、访问权限和 storage.json；现有数据未被重置。"
LangString matchaclawStorageTitle 1041 "MatchaClaw のデータフォルダー"
LangString matchaclawStorageSubtitle 1041 "MatchaClaw のデータの保存先を選択してください。"
LangString matchaclawStorageHelp 1041 "アプリのインストール先以外の空のフォルダーを選択してください。"
LangString matchaclawStorageLabel 1041 "データフォルダー(&D):"
LangString matchaclawStorageBrowse 1041 "参照(&B)..."
LangString matchaclawStorageError 1041 "データフォルダーを準備できません。フォルダー、ドライブ、アクセス権、storage.json を確認してください。既存のデータはリセットされていません。"
LangString matchaclawStorageTitle 1049 "Папка данных MatchaClaw"
LangString matchaclawStorageSubtitle 1049 "Выберите, где MatchaClaw будет хранить ваши данные."
LangString matchaclawStorageHelp 1049 "Выберите пустую папку вне каталога установки приложения."
LangString matchaclawStorageLabel 1049 "Папка &данных:"
LangString matchaclawStorageBrowse 1049 "&Обзор..."
LangString matchaclawStorageError 1049 "Не удалось подготовить папку данных. Проверьте папку, диск, права доступа и storage.json. Существующие данные не сброшены."

Function MatchaClawStorageSetupAsUser
  StrCpy $2 1
  StrCpy $3 ""
  ; Environment APPDATA belongs to this user; $APPDATA can mean ProgramData.
  ReadEnvStr $4 "APPDATA"
  ${if} $4 == ""
    Return
  ${endIf}
  StrCpy $4 "$4\matchaclaw"

  ${if} $0 == "inspect"
    ; Keep Unicode paths out of nsExec's code-page-dependent stdout conversion.
    InitPluginsDir
    ClearErrors
    GetTempFileName $5 "$PLUGINSDIR"
    IfErrors _matchaclaw_storage_return
    Delete "$5"
    IfErrors _matchaclaw_storage_return
    nsExec::ExecToStack '"$INSTDIR\resources\bin\bun.exe" "$INSTDIR\resources\storage\setup.cjs" inspect --bootstrap "$4" --install "$INSTDIR\." --output "$5"'
    Pop $2
    Pop $7
    ${if} $2 == 0
    ${orIf} $2 == 10
    ${orIf} $2 == 20
      ClearErrors
      FileOpen $6 "$5" r
      ${if} ${Errors}
        StrCpy $2 1
      ${else}
        FileReadUTF16LE $6 $3
        FileReadUTF16LE $6 $7
        FileClose $6
        ${if} $3 == ""
        ${orIf} $7 != ""
          StrCpy $2 1
          StrCpy $3 ""
        ${endIf}
      ${endIf}
    ${endIf}
    Delete "$5"
  ${else}
    ${if} $1 == ""
      nsExec::ExecToStack '"$INSTDIR\resources\bin\bun.exe" "$INSTDIR\resources\storage\setup.cjs" apply --bootstrap "$4" --install "$INSTDIR\."'
    ${else}
      ; A quote is not a Windows path character and must not become a CLI flag.
      ${StrStr} $7 $1 '$\"'
      ${if} $7 != ""
        Return
      ${endIf}
      nsExec::ExecToStack '"$INSTDIR\resources\bin\bun.exe" "$INSTDIR\resources\storage\setup.cjs" apply --bootstrap "$4" --install "$INSTDIR\." --root "$1\."'
    ${endIf}
    Pop $2
    Pop $7
  ${endIf}
  _matchaclaw_storage_return:
FunctionEnd

Function MatchaClawStorageSetupFailed
  MessageBox MB_OK|MB_ICONSTOP "$(matchaclawStorageError)" /SD IDOK
  SetErrorLevel 2
  Quit
FunctionEnd

!macro customFinishPage
Function MatchaClawStoragePageCreate
  StrCpy $0 "inspect"
  StrCpy $1 ""
  Call MatchaClawStorageSetup
  ${if} $2 == 0
    Abort
  ${elseIf} $2 == 10
    StrCpy $0 "apply"
    Call MatchaClawStorageSetup
    ${if} $2 != 0
      Call MatchaClawStorageSetupFailed
    ${endIf}
    Abort
  ${elseIf} $2 != 20
    Call MatchaClawStorageSetupFailed
  ${endIf}
  StrCpy $matchaclawStorageRoot $3
  !insertmacro MUI_HEADER_TEXT "$(matchaclawStorageTitle)" "$(matchaclawStorageSubtitle)"
  nsDialogs::Create 1018
  Pop $matchaclawStorageDialog
  ${if} $matchaclawStorageDialog == error
    Call MatchaClawStorageSetupFailed
  ${endIf}
  ${NSD_CreateLabel} 0u 0u 100% 26u "$(matchaclawStorageHelp)"
  Pop $0
  ${NSD_CreateLabel} 0u 34u 100% 12u "$(matchaclawStorageLabel)"
  Pop $0
  ${NSD_CreateDirRequest} 0u 50u 220u 14u "$matchaclawStorageRoot"
  Pop $matchaclawStorageInput
  ${NSD_CreateBrowseButton} 226u 49u 74u 16u "$(matchaclawStorageBrowse)"
  Pop $0
  ${NSD_OnClick} $0 MatchaClawStorageBrowse
  SendMessage $mui.Button.Next ${WM_SETTEXT} 0 "STR:$(^NextBtn)"
  EnableWindow $mui.Button.Cancel 1
  nsDialogs::Show
FunctionEnd

Function MatchaClawStorageBrowse
  Pop $0
  ${NSD_GetText} $matchaclawStorageInput $0
  nsDialogs::SelectFolderDialog "$(matchaclawStorageTitle)" "$0"
  Pop $0
  ${if} $0 != error
    ${NSD_SetText} $matchaclawStorageInput $0
  ${endIf}
FunctionEnd

Function MatchaClawStoragePageLeave
  ${NSD_GetText} $matchaclawStorageInput $matchaclawStorageRoot
  ${if} $matchaclawStorageRoot != ""
    StrCpy $0 "apply"
    StrCpy $1 $matchaclawStorageRoot
    Call MatchaClawStorageSetup
    ${if} $2 == 0
      Return
    ${endIf}
  ${endIf}
  MessageBox MB_OK|MB_ICONEXCLAMATION "$(matchaclawStorageError)"
  Abort
FunctionEnd

  Page custom MatchaClawStoragePageCreate MatchaClawStoragePageLeave
  ; Preserve electron-builder's normal Finish-page launch behavior.
  !ifndef HIDE_RUN_AFTER_FINISH
    Function StartApp
      ${if} ${isUpdated}
        StrCpy $1 "--updated"
      ${else}
        StrCpy $1 ""
      ${endif}
      ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
    FunctionEnd
    !define MUI_FINISHPAGE_RUN
    !define MUI_FINISHPAGE_RUN_FUNCTION "StartApp"
  !endif
  !insertmacro MUI_PAGE_FINISH
!macroend

Function MatchaClawMoveLegacyInstallDir
  Exch $R6

  ${if} $R6 == ""
    Goto _matchaclaw_legacy_move_done
  ${endIf}
  ${if} $R6 == $INSTDIR
    Goto _matchaclaw_legacy_move_done
  ${endIf}

  IfFileExists "$R6\" 0 _matchaclaw_legacy_move_done
    DetailPrint "Moving previous MatchaClaw installation at $R6 out of the way..."
    SetOutPath $TEMP
    nsExec::ExecToStack `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "Get-CimInstance -ClassName Win32_Process | Where-Object { $$_.ExecutablePath -and $$_.ExecutablePath.StartsWith('$R6', [System.StringComparison]::OrdinalIgnoreCase) } | ForEach-Object { Stop-Process -Id $$_.ProcessId -Force -ErrorAction SilentlyContinue }"`
    Pop $0
    Pop $1
    Sleep 1000
    StrCpy $R8 0

  _matchaclaw_legacy_find_free_stale:
    IfFileExists "$R6._stale_$R8\" 0 _matchaclaw_legacy_found_free_stale
    IntOp $R8 $R8 + 1
    Goto _matchaclaw_legacy_find_free_stale

  _matchaclaw_legacy_found_free_stale:
    ClearErrors
    Rename "$R6" "$R6._stale_$R8"
    IfErrors 0 _matchaclaw_legacy_stale_moved
      DetailPrint "Waiting for file locks at $R6 to clear..."
      nsExec::ExecToStack `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "Get-CimInstance -ClassName Win32_Process | Where-Object { $$_.ExecutablePath -and $$_.ExecutablePath.StartsWith('$R6', [System.StringComparison]::OrdinalIgnoreCase) } | ForEach-Object { Stop-Process -Id $$_.ProcessId -Force -ErrorAction SilentlyContinue }"`
      Pop $0
      Pop $1
      Sleep 2000
      ClearErrors
      Rename "$R6" "$R6._stale_$R8"
      IfErrors 0 _matchaclaw_legacy_stale_moved
      DetailPrint "Removing previous MatchaClaw installation at $R6..."
      nsExec::ExecToStack 'cmd.exe /c rd /s /q "$R6"'
      Pop $0
      Pop $1
      Goto _matchaclaw_legacy_move_done
  _matchaclaw_legacy_stale_moved:
    ExecShell "" "cmd.exe" `/c ping -n 61 127.0.0.1 >nul & rd /s /q "$R6._stale_$R8"` SW_HIDE

  _matchaclaw_legacy_move_done:
    ClearErrors
    Pop $R6
FunctionEnd

!macro matchaclawMoveLegacyInstallDir ROOT_KEY
  ReadRegStr $R6 ${ROOT_KEY} "${INSTALL_REGISTRY_KEY}" InstallLocation
  Push $R6
  Call MatchaClawMoveLegacyInstallDir
!macroend
!endif

!macro customCheckAppRunning
  ; Make stage logs visible on assisted installers (defaults to hidden).
  SetDetailsPrint both
  DetailPrint "Preparing installation..."
  DetailPrint "Extracting MatchaClaw runtime files. This can take a few minutes on slower disks or while antivirus scanning is active."

  ; Pre-emptively remove old shortcuts to prevent the Windows "Missing Shortcut"
  ; dialog during upgrades.  The built-in NSIS uninstaller deletes MatchaClaw.exe
  ; *before* removing shortcuts; Windows Shell link tracking can detect the
  ; broken target in that brief window and pop a resolver dialog.
  ; Delete is a silent no-op when the file doesn't exist (safe for fresh installs).
  Delete "$DESKTOP\${PRODUCT_NAME}.lnk"
  Delete "$SMPROGRAMS\${PRODUCT_NAME}.lnk"

  ${nsProcess::FindProcess} "${APP_EXECUTABLE_FILENAME}" $R0

  ${if} $R0 == 0
    ${if} ${isUpdated}
      # Auto-update: the app is already shutting down (quitAndInstall was called).
      # Give the app a chance to stop the Gateway process tree before force-kill.
      DetailPrint `Waiting for "${PRODUCT_NAME}" to finish shutting down...`
      Sleep 8000
      ${nsProcess::FindProcess} "${APP_EXECUTABLE_FILENAME}" $R0
      ${if} $R0 != 0
        # App exited cleanly. Still kill long-lived child processes that may
        # not have followed the app's graceful exit.
        nsExec::ExecToStack 'taskkill /F /IM openclaw-gateway.exe'
        Pop $0
        Pop $1
        Goto done_killing
      ${endIf}
    ${endIf}
    ${if} ${isUpdated} ; skip the dialog for auto-updates
    ${else}
      MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "$(appRunning)" /SD IDOK IDOK doStopProcess
      Quit
    ${endIf}

    doStopProcess:
    DetailPrint `Closing running "${PRODUCT_NAME}"...`

    ; Kill all processes whose executable lives inside $INSTDIR. This covers
    ; MatchaClaw.exe, openclaw-gateway.exe, bundled node/python/uv processes,
    ; and any child process that might hold file locks in the install dir.
    nsExec::ExecToStack `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "Get-CimInstance -ClassName Win32_Process | Where-Object { $$_.ExecutablePath -and $$_.ExecutablePath.StartsWith('$INSTDIR', [System.StringComparison]::OrdinalIgnoreCase) } | ForEach-Object { Stop-Process -Id $$_.ProcessId -Force -ErrorAction SilentlyContinue }"`
    Pop $0
    Pop $1

    ${if} $0 != 0
      ; PowerShell failed (policy restriction, etc.) - fall back to name-based kill.
      nsExec::ExecToStack 'taskkill /F /T /IM "${APP_EXECUTABLE_FILENAME}"'
      Pop $0
      Pop $1
    ${endIf}

    ; Also kill the known detached Gateway process by name. Do not kill uv.exe
    ; globally because it is a common package manager outside MatchaClaw.
    nsExec::ExecToStack 'taskkill /F /IM openclaw-gateway.exe'
    Pop $0
    Pop $1

    ; Wait for Windows to fully release file handles after process termination.
    Sleep 5000
    DetailPrint "Processes terminated. Continuing installation..."

    done_killing:
      ${nsProcess::Unload}
  ${endIf}

  ; Orphan cleanup is needed only for an existing install. On a fresh install
  ; it would scan every process and wait without a possible file lock to release.
  IfFileExists "$INSTDIR\" 0 _existing_install_cleanup_done

  ; Even if MatchaClaw.exe was not detected, orphan child processes from a
  ; previous crash or unclean shutdown may still hold file locks inside $INSTDIR.
  nsExec::ExecToStack `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "Get-CimInstance -ClassName Win32_Process | Where-Object { $$_.ExecutablePath -and $$_.ExecutablePath.StartsWith('$INSTDIR', [System.StringComparison]::OrdinalIgnoreCase) } | ForEach-Object { Stop-Process -Id $$_.ProcessId -Force -ErrorAction SilentlyContinue }"`
  Pop $0
  Pop $1

  ; Name-based fallback catches installs moved between directories.
  nsExec::ExecToStack 'taskkill /F /T /IM "${APP_EXECUTABLE_FILENAME}"'
  Pop $0
  Pop $1
  nsExec::ExecToStack 'taskkill /F /IM openclaw-gateway.exe'
  Pop $0
  Pop $1

  ; Brief wait for handle release. The main wait already ran if the app was open.
  Sleep 2000
  _existing_install_cleanup_done:

  ; Do not continue while the old UI process is still alive. Continuing can leave
  ; the old window/process in place after an otherwise successful extraction.
  StrCpy $R7 0
  _matchaclaw_verify_closed:
    nsExec::ExecToStack `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "if (Get-CimInstance -ClassName Win32_Process | Where-Object { $$_.Name -ieq '${APP_EXECUTABLE_FILENAME}' }) { exit 0 } else { exit 1 }"`
    Pop $R0
    Pop $R1
    ${if} $R0 != 0
      nsExec::ExecToStack 'cmd.exe /c tasklist /FI "IMAGENAME eq ${APP_EXECUTABLE_FILENAME}" | find /I "${APP_EXECUTABLE_FILENAME}" >nul'
      Pop $R0
      Pop $R1
    ${endIf}
    ${if} $R0 == 0
      IntOp $R7 $R7 + 1
      DetailPrint `Waiting for "${PRODUCT_NAME}" to close (attempt $R7)...`
      nsExec::ExecToStack 'taskkill /F /T /IM "${APP_EXECUTABLE_FILENAME}"'
      Pop $0
      Pop $1
      nsExec::ExecToStack `cmd.exe /c wmic process where "name='${APP_EXECUTABLE_FILENAME}'" call terminate`
      Pop $0
      Pop $1
      Sleep 2000
      ${if} $R7 < 5
        Goto _matchaclaw_verify_closed
      ${endIf}
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "MatchaClaw is still running and cannot be replaced safely. Please close MatchaClaw and retry installation." /SD IDCANCEL IDRETRY _matchaclaw_verify_closed
      SetErrorLevel 2
      Quit
    ${endIf}

  !ifndef BUILD_UNINSTALLER
    StrCpy $matchaclawRollbackDir ""

    ; Prevent NSIS itself from holding $INSTDIR as current working directory before
    ; the rename check. Windows refuses to rename a directory held as CWD.
    SetOutPath $TEMP

    ; Cover per-user <-> per-machine migrations and custom old install locations.
    !insertmacro matchaclawMoveLegacyInstallDir HKCU
    !insertmacro matchaclawMoveLegacyInstallDir HKLM

    ; Move the old install directory aside before extraction. electron-builder
    ; extracts to a temp dir then CopyFiles into $INSTDIR; any locked file in the
    ; old tree makes CopyFiles fail and triggers the misleading "app cannot close"
    ; retry loop. Renaming the directory first gives extraction a clean target.
    IfFileExists "$INSTDIR\" 0 _instdir_clean
      StrCpy $R8 0
    _find_free_stale:
      IfFileExists "$INSTDIR._stale_$R8\" 0 _found_free_stale
      IntOp $R8 $R8 + 1
      Goto _find_free_stale

    _found_free_stale:
      ClearErrors
      Rename "$INSTDIR" "$INSTDIR._stale_$R8"
      IfErrors 0 _stale_moved
        nsExec::ExecToStack 'cmd.exe /c rd /s /q "$INSTDIR"'
        Pop $0
        Pop $1
        Sleep 2000
        RMDir "$INSTDIR"
        IfFileExists "$INSTDIR\" 0 _recreate_clean_instdir
          DetailPrint "Failed to remove previous installation directory; aborting to avoid leaving the old version installed."
          MessageBox MB_OK|MB_ICONEXCLAMATION "Unable to replace the previous MatchaClaw installation because files are still locked. Please close MatchaClaw and retry installation." /SD IDOK
          SetErrorLevel 2
          Quit
      _recreate_clean_instdir:
        CreateDirectory "$INSTDIR"
        Goto _instdir_clean
    _stale_moved:
      StrCpy $matchaclawRollbackDir "$INSTDIR._stale_$R8"
      CreateDirectory "$INSTDIR"
    _instdir_clean:

    ; If a fallback delete left old files behind, remove the legacy skills subtree
    ; before extraction so stale bundled skills cannot survive an overwrite install.
    IfFileExists "$INSTDIR\resources\openclaw\skills\" 0 _openclaw_skills_clean
      DetailPrint "Removing stale bundled OpenClaw skills from previous install..."
      RMDir /r "$INSTDIR\resources\openclaw\skills"
      IfFileExists "$INSTDIR\resources\openclaw\skills\" 0 _openclaw_skills_clean
        nsExec::ExecToStack 'cmd.exe /c rd /s /q "$INSTDIR\resources\openclaw\skills"'
        Pop $0
        Pop $1
    _openclaw_skills_clean:

    ; Opposite-hive registry cleanup runs in customInstall after successful
    ; extraction, so a failed update can still keep the old uninstall entries.
  !endif
!macroend

!macro customInstall
  ${if} ${Silent}
  ${orIf} ${isUpdated}
    StrCpy $0 "apply"
    StrCpy $1 ""
    Call MatchaClawStorageSetup
    ${if} $2 != 0
      Call MatchaClawStorageSetupFailed
    ${endIf}
  ${endIf}

  ; Now that new files and current-hive registry entries have been written, remove
  ; stale entries from the opposite install scope.
  DetailPrint "Clearing stale MatchaClaw registry entries from the opposite install scope..."
  ${if} $installMode == "all"
    DeleteRegKey HKCU "${UNINSTALL_REGISTRY_KEY}"
    DeleteRegKey HKCU "${INSTALL_REGISTRY_KEY}"
    !ifdef UNINSTALL_REGISTRY_KEY_2
      DeleteRegKey HKCU "${UNINSTALL_REGISTRY_KEY_2}"
    !endif
  ${else}
    DeleteRegKey HKLM "${UNINSTALL_REGISTRY_KEY}"
    DeleteRegKey HKLM "${INSTALL_REGISTRY_KEY}"
    !ifdef UNINSTALL_REGISTRY_KEY_2
      DeleteRegKey HKLM "${UNINSTALL_REGISTRY_KEY_2}"
    !endif
  ${endIf}
  ClearErrors

  ; Async cleanup of old dirs left by the rename loop in customCheckAppRunning.
  ; Wait 60s before deletion to avoid I/O contention with first launch.
  IfFileExists "$INSTDIR._stale_0\" 0 _ci_stale_cleaned
    ExecShell "" "cmd.exe" `/c ping -n 61 127.0.0.1 >nul & cd /d "$INSTDIR\.." & for /d %D in ("$INSTDIR._stale_*") do rd /s /q "%D"` SW_HIDE
  _ci_stale_cleaned:

  DetailPrint "Core files extracted. Finalizing system integration..."

  ; Remove the legacy bundled OpenClaw skills directory during overwrite installs.
  ; Current builds use resources\preinstalled-skills; keeping the old subtree can
  ; leave stale skills such as apple-notes or discord visible after an upgrade.
  IfFileExists "$INSTDIR\resources\openclaw\skills\" 0 _ci_legacySkillsDone
    DetailPrint "Removing stale bundled OpenClaw skills from previous install..."
    RMDir /r "$INSTDIR\resources\openclaw\skills"
    IfFileExists "$INSTDIR\resources\openclaw\skills\" 0 _ci_legacySkillsDone
      nsExec::ExecToStack 'cmd.exe /c rd /s /q "$INSTDIR\resources\openclaw\skills"'
      Pop $0
      Pop $1
  _ci_legacySkillsDone:

  ; Enable Windows long path support (Windows 10 1607+ / Windows 11).
  ; pnpm virtual store paths can exceed the default MAX_PATH limit of 260 chars.
  ; Writing to HKLM requires admin privileges; on per-user installs without
  ; elevation this call silently fails — no crash, just no key written.
  DetailPrint "Enabling long-path support (if permissions allow)..."
  WriteRegDWORD HKLM "SYSTEM\CurrentControlSet\Control\FileSystem" "LongPathsEnabled" 1

  ; Add $INSTDIR to Windows Defender exclusions so real-time scanning does not
  ; block the first launch. Requires elevation; non-admin installs fail silently.
  DetailPrint "Configuring Windows Defender exclusion..."
  nsExec::ExecToStack `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "Add-MpPreference -ExclusionPath '$INSTDIR' -ErrorAction SilentlyContinue"`
  Pop $0
  Pop $1

  ; Use PowerShell to update the current user's PATH.
  ; This avoids NSIS string-buffer limits and preserves long PATH values.
  DetailPrint "Updating user PATH for bundled CLIs..."
  InitPluginsDir
  ClearErrors
  File "/oname=$PLUGINSDIR\update-user-path.ps1" "${PROJECT_DIR}\resources\cli\win32\update-user-path.ps1"
  nsExec::ExecToStack '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\update-user-path.ps1" -Action add -CliDir "$INSTDIR\resources\cli"'
  Pop $0
  Pop $1
  StrCmp $0 "error" 0 +2
    DetailPrint "Warning: Failed to launch PowerShell while updating PATH."
  StrCmp $0 "timeout" 0 +2
    DetailPrint "Warning: PowerShell PATH update timed out."
  StrCmp $0 "0" 0 +2
    Goto _ci_done
  DetailPrint "Warning: PowerShell PATH update exited with code $0."

  _ci_done:
  DetailPrint "Installation steps complete."
!macroend

!macro customUnInstall
  ; Remove Windows Defender exclusion added during install.
  nsExec::ExecToStack `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "Remove-MpPreference -ExclusionPath '$INSTDIR' -ErrorAction SilentlyContinue"`
  Pop $0
  Pop $1

  ; Remove resources\cli from user PATH via PowerShell so long PATH values are handled safely
  InitPluginsDir
  ClearErrors
  File "/oname=$PLUGINSDIR\update-user-path.ps1" "${PROJECT_DIR}\resources\cli\win32\update-user-path.ps1"
  nsExec::ExecToStack '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\update-user-path.ps1" -Action remove -CliDir "$INSTDIR\resources\cli"'
  Pop $0
  Pop $1
  StrCmp $0 "error" 0 +2
    DetailPrint "Warning: Failed to launch PowerShell while removing PATH entry."
  StrCmp $0 "timeout" 0 +2
    DetailPrint "Warning: PowerShell PATH removal timed out."
  StrCmp $0 "0" 0 +2
    Goto _cu_pathDone
  DetailPrint "Warning: PowerShell PATH removal exited with code $0."

  _cu_pathDone:

  ; Configured storage is independent of the application installation.
  IfFileExists "$APPDATA\matchaclaw\storage.json" _cu_skipRemove 0
  ReadEnvStr $R4 "APPDATA"
  IfFileExists "$R4\matchaclaw\storage.json" _cu_skipRemove 0

  ; Ask user if they want to remove AppData (preserves .openclaw)
  MessageBox MB_YESNO|MB_ICONQUESTION \
    "Do you want to remove MatchaClaw application data?$\r$\n$\r$\nThis will delete:$\r$\n  • AppData\Local\MatchaClaw (local app data)$\r$\n  • AppData\Roaming\MatchaClaw (roaming app data)$\r$\n$\r$\nYour .openclaw folder (configuration & skills) will be preserved.$\r$\nSelect 'No' to keep all data for future reinstallation." \
    /SD IDNO IDYES _cu_removeData IDNO _cu_skipRemove

  _cu_removeData:
    ; Kill lingering MatchaClaw processes before deleting electron-store data.
    ${nsProcess::FindProcess} "${APP_EXECUTABLE_FILENAME}" $R0
    ${if} $R0 == 0
      nsExec::ExecToStack 'taskkill /F /T /IM "${APP_EXECUTABLE_FILENAME}"'
      Pop $0
      Pop $1
    ${endIf}
    ${nsProcess::Unload}

    ; Wait for processes to fully exit and release file handles.
    Sleep 2000

    ; --- Always remove current user's AppData first ---
    ; NOTE: .openclaw directory is intentionally preserved (user configuration & skills)
    RMDir /r "$LOCALAPPDATA\MatchaClaw"
    RMDir /r "$APPDATA\MatchaClaw"

    ; Retry if directories still exist because a file handle was released late.
    IfFileExists "$LOCALAPPDATA\MatchaClaw\*.*" 0 _cu_localDone
      Sleep 3000
      RMDir /r "$LOCALAPPDATA\MatchaClaw"
      IfFileExists "$LOCALAPPDATA\MatchaClaw\*.*" 0 _cu_localDone
        nsExec::ExecToStack 'cmd.exe /c rd /s /q "$LOCALAPPDATA\MatchaClaw"'
        Pop $0
        Pop $1
    _cu_localDone:

    IfFileExists "$APPDATA\MatchaClaw\*.*" 0 _cu_roamingDone
      Sleep 3000
      RMDir /r "$APPDATA\MatchaClaw"
      IfFileExists "$APPDATA\MatchaClaw\*.*" 0 _cu_roamingDone
        nsExec::ExecToStack 'cmd.exe /c rd /s /q "$APPDATA\MatchaClaw"'
        Pop $0
        Pop $1
    _cu_roamingDone:

    StrCpy $R3 ""
    IfFileExists "$LOCALAPPDATA\MatchaClaw\*.*" 0 +2
      StrCpy $R3 "$R3$\r$\n  • $LOCALAPPDATA\MatchaClaw"
    IfFileExists "$APPDATA\MatchaClaw\*.*" 0 +2
      StrCpy $R3 "$R3$\r$\n  • $APPDATA\MatchaClaw"
    StrCmp $R3 "" _cu_cleanupOk
      MessageBox MB_OK|MB_ICONEXCLAMATION \
        "Some data directories could not be removed (files may be in use):$\r$\n$R3$\r$\n$\r$\nPlease delete them manually after restarting your computer."
    _cu_cleanupOk:

    ; --- For per-machine (all users) installs, enumerate all user profiles ---
    StrCpy $R0 0

  _cu_enumLoop:
    EnumRegKey $R1 HKLM "SOFTWARE\Microsoft\Windows NT\CurrentVersion\ProfileList" $R0
    StrCmp $R1 "" _cu_enumDone

    ReadRegStr $R2 HKLM "SOFTWARE\Microsoft\Windows NT\CurrentVersion\ProfileList\$R1" "ProfileImagePath"
    StrCmp $R2 "" _cu_enumNext

    ; ExpandEnvStrings requires distinct src and dest registers.
    ExpandEnvStrings $R3 $R2
    StrCmp $R3 $PROFILE _cu_enumNext

    ; NOTE: .openclaw directory is intentionally preserved for all users
    IfFileExists "$R3\AppData\Roaming\MatchaClaw\storage.json" _cu_enumNext 0
    RMDir /r "$R3\AppData\Local\MatchaClaw"
    RMDir /r "$R3\AppData\Roaming\MatchaClaw"

  _cu_enumNext:
    IntOp $R0 $R0 + 1
    Goto _cu_enumLoop

  _cu_enumDone:
  _cu_skipRemove:
!macroend
