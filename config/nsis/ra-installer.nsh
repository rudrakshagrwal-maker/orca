; RA: Restrict process checks and PATH cleanup to the RA installation directory.
!include "${__FILEDIR__}\orca-process-check.nsh"
!include "${__FILEDIR__}\orca-user-path-cleanup.nsh"

; RA: Give this installer its own current-user directory.
!macro preInit
  SetRegView 64
  WriteRegExpandStr HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation "$LOCALAPPDATA\Programs\Orca-RA"
  SetRegView 32
  WriteRegExpandStr HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation "$LOCALAPPDATA\Programs\Orca-RA"
!macroend

!macro customUnInstall
  ${ifNot} ${isUpdated}
    !insertmacro ORCA_REMOVE_USER_PATH_ENTRY "$INSTDIR\resources\bin"
  ${endIf}
!macroend
