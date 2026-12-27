#!/usr/bin/env python3
"""Las tres claves con que el servidor le avisa a Apple cuando se elimina una cuenta (26 dic 2026). Lo corre `.github/workflows/apple-renovar.yml` cada 3 meses.

Uso:  SUPABASE_ACCESS_TOKEN=… python3 scripts/apple-claves-de-revocar.py RUTA_AL_ARCHIVO.p8 KEY_ID TEAM_ID REF_DE_SUPABASE
Una clave por identificador, porque Apple solo deja revocar con el mismo con que se obtuvo el permiso. Antes de guardarlas le pregunta a Apple con un código inventado: si
contesta `invalid_grant`, reconoció la clave y solo rechazó el código. Escribe nombres y respuestas; NUNCA una clave. Los nombres son los de `CLAVES` en
`supabase/functions/apple-permiso/permiso.js` (los compara `scripts/prueba-apple-permiso.mjs`).
"""
import importlib.util, json, os, pathlib, sys, urllib.error, urllib.parse, urllib.request

CLAVES = {
    'com.traininglabapp.app': 'APPLE_SECRETO_APP',
    'com.traininglabapp.pruebas': 'APPLE_SECRETO_COMPLETA',
    'com.traininglabapp.web': 'APPLE_SECRETO_WEB',
}

def pide(url: str, datos: bytes, cabeceras: dict) -> tuple:
    try:
        with urllib.request.urlopen(urllib.request.Request(url, data=datos, headers=cabeceras, method='POST'), timeout=30) as r:
            return r.status, r.read().decode('utf-8', 'replace')
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode('utf-8', 'replace')

def apple_dice(cliente: str, clave: str) -> str:
    cuerpo = urllib.parse.urlencode({'client_id': cliente, 'client_secret': clave, 'grant_type': 'authorization_code', 'code': 'codigo-inventado'}).encode()
    _, texto = pide('https://appleid.apple.com/auth/token', cuerpo, {'Content-Type': 'application/x-www-form-urlencoded'})
    try:
        return str(json.loads(texto).get('error'))[:40]
    except ValueError:
        return 'respuesta ilegible'

def main(ruta: str, key_id: str, team_id: str, ref: str) -> int:
    donde = importlib.util.spec_from_file_location('apple_secreto', pathlib.Path(__file__).with_name('apple-secreto.py'))
    modulo = importlib.util.module_from_spec(donde)
    donde.loader.exec_module(modulo)
    buenas, malas = [], 0
    for cliente, nombre in CLAVES.items():
        clave = modulo.fabrica(ruta, key_id, team_id, cliente)
        dice = apple_dice(cliente, clave)
        print(f'{nombre}: Apple contestó {dice}')
        if dice == 'invalid_grant':
            buenas.append({'name': nombre, 'value': clave})
        else:
            malas += 1
    if buenas:
        estado, _ = pide(f'https://api.supabase.com/v1/projects/{ref}/secrets', json.dumps(buenas).encode(),
                         {'Authorization': f"Bearer {os.environ['SUPABASE_ACCESS_TOKEN']}", 'Content-Type': 'application/json', 'User-Agent': 'renovar-claves'})
        print(f'Guardar {len(buenas)} claves en las funciones: {estado}')
        if not 200 <= estado < 300:
            return 1
    print('CLAVES DE REVOCAR: BIEN' if not malas else f'CLAVES DE REVOCAR: {malas} no las reconoció Apple')
    return 1 if malas else 0

if __name__ == '__main__':
    if len(sys.argv) != 5:
        sys.exit(__doc__)
    sys.exit(main(*sys.argv[1:5]))
