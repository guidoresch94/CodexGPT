# Registro de limpieza — TCL 55V6B (Google TV)

Reglas: solo `pm disable-user --user 0 <paquete>` (reversible). Nada de `pm uninstall`, root ni flasheos.
Para deshacer cualquier paquete: `adb shell pm enable <paquete>`

Paquetes protegidos (no se tocan): com.tcl.tv, com.tcl.tvinput, com.tcl.autopair,
com.google.android.tv.remote.service, com.tcl.tcl_bt_rcu_service, com.google.android.gms,
com.google.android.gsf. El launcher de Google no se desactiva hasta que el alternativo funcione.

## Mediciones
- Antes: `mediciones/antes/` (pendiente)
- Después: `mediciones/despues/` (pendiente)

## Lotes

<!-- Plantilla por paquete:
| Paquete | Qué hace | Por qué se desactiva | Deshacer |
|---|---|---|---|
| `com.ejemplo` | ... | ... | `adb shell pm enable com.ejemplo` |
Resultado de la comprobación (HDMI/antena, mando, Netflix, Prime Video, Disney+, YouTube): ...
-->
