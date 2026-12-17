; Arkpm puede seguir en memoria aunque no haya ventana (bandeja / segundo plano) o quedarse preguntando «¿Cerrar Arkpm?»
; cuando el instalador le pide cerrarse de forma amable. Por eso, antes de instalar o desinstalar se cierra a la fuerza.
!macro customCheckAppRunning
  nsExec::Exec 'taskkill /F /T /IM "${APP_EXECUTABLE_FILENAME}"'
  Pop $0
  Sleep 1500
!macroend
