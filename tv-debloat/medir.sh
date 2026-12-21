#!/usr/bin/env bash
# Mediciones SOLO DE LECTURA de la TV (no cambia nada).
# Uso:  ./medir.sh <IP_DE_LA_TV> antes     (al principio)
#       ./medir.sh <IP_DE_LA_TV> despues   (al terminar)
set -euo pipefail
IP="${1:?Falta la IP de la TV}"
FASE="${2:?Indica 'antes' o 'despues'}"
DIR="$(cd "$(dirname "$0")" && pwd)/mediciones/$FASE"
mkdir -p "$DIR"

command -v adb >/dev/null || { echo "adb no está instalado"; exit 1; }
adb version | head -1
adb connect "$IP:5555"
adb -s "$IP:5555" wait-for-device
A="adb -s $IP:5555"

# Las tres medidas obligatorias
$A shell dumpsys meminfo          > "$DIR/meminfo.txt"
$A shell pm list packages -s      > "$DIR/paquetes-sistema.txt"
$A shell pm list packages -d      > "$DIR/paquetes-desactivados.txt"
# Extras de solo lectura para poder proponer lotes con datos reales
$A shell pm list packages -3      > "$DIR/paquetes-usuario.txt"
$A shell pm list packages         > "$DIR/paquetes-todos.txt"
$A shell getprop ro.product.model > "$DIR/modelo.txt"
$A shell getprop ro.build.version.release >> "$DIR/modelo.txt"
$A shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME > "$DIR/launcher-actual.txt" || true

echo "Hecho. Ficheros en: $DIR"
wc -l "$DIR"/*.txt
grep -E "Total RAM|Free RAM|Used RAM" "$DIR/meminfo.txt" || true
