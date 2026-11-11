; Included only in the private Windows test build (electron-builder.config.cjs,
; COLLABUTE_NO_UPDATE_FEED=1). At compile time it writes the names the
; installer really uses, as electron-builder passed them to makensis, to
; out/release/windows-installer-names.txt. scripts/verify-windows-test-build.ts
; fails the build unless they all differ from the production Collabute's.
; It adds nothing to the installer itself.
!ifndef BUILD_UNINSTALLER
  !define /redef COLLABUTE_NAMES_FILE "${PROJECT_DIR}/out/release/windows-installer-names.txt"
  !if /FileExists "${COLLABUTE_NAMES_FILE}"
    !delfile "${COLLABUTE_NAMES_FILE}"
  !endif
  !appendfile /CHARSET=UTF8 "${COLLABUTE_NAMES_FILE}" "PRODUCT_NAME=${PRODUCT_NAME}$\n"
  !appendfile /CHARSET=UTF8 "${COLLABUTE_NAMES_FILE}" "PRODUCT_FILENAME=${PRODUCT_FILENAME}$\n"
  !appendfile /CHARSET=UTF8 "${COLLABUTE_NAMES_FILE}" "APP_FILENAME=${APP_FILENAME}$\n"
  !appendfile /CHARSET=UTF8 "${COLLABUTE_NAMES_FILE}" "SHORTCUT_NAME=${SHORTCUT_NAME}$\n"
  !appendfile /CHARSET=UTF8 "${COLLABUTE_NAMES_FILE}" "APP_ID=${APP_ID}$\n"
  !appendfile /CHARSET=UTF8 "${COLLABUTE_NAMES_FILE}" "APP_GUID=${APP_GUID}$\n"
  !appendfile /CHARSET=UTF8 "${COLLABUTE_NAMES_FILE}" "UNINSTALL_DISPLAY_NAME=${UNINSTALL_DISPLAY_NAME}$\n"
  !undef COLLABUTE_NAMES_FILE
!endif
