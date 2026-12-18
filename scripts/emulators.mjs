// Arranca el simulador de Firebase. Pide Java 21 o más nuevo: si existe, usa el que trae Android Studio.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const jbr = 'C:\\Program Files\\Android\\Android Studio\\jbr'
const env = { ...process.env }
if (existsSync(`${jbr}\\bin\\java.exe`)) {
  const key = Object.keys(env).find((k) => k.toLowerCase() === 'path') ?? 'PATH'
  env.JAVA_HOME = jbr
  env[key] = `${jbr}\\bin;${env[key]}`
}
// Los datos de prueba se guardan al cerrar (Ctrl+C) y se cargan al abrir. Van fuera de OneDrive,
// porque OneDrive bloquea la carpeta mientras Firebase la escribe.
const data = join(homedir(), 'english-academy-datos')
const keep = process.argv.includes('--fresh') ? [] : [...(existsSync(join(data, 'firebase-export-metadata.json')) ? ['--import', data] : []), '--export-on-exit', data]
const extra = process.argv.slice(2).filter((a) => a !== '--fresh')
// "demo-" = proyecto de mentira: Firebase garantiza que no toca nada real
const child = spawn(process.execPath, ['node_modules/firebase-tools/lib/bin/firebase.js', 'emulators:start', '--project', 'demo-english-academy', ...keep, ...extra], { env, stdio: 'inherit' })
process.on('SIGINT', () => {}) // espera a que Firebase termine de guardar
child.on('exit', (code) => process.exit(code ?? 1))
