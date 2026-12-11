import type { ContainerErrorCode, ContainerHostOs } from '@shared/types'

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B'
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return `${value >= 100 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`
}

export type EngineGuide = { textKey: string; command: string | null }

/** Install/start guidance per failure code and OS (commands are shown to copy, never run). */
export function engineGuide(code: ContainerErrorCode, os: ContainerHostOs): EngineGuide | null {
  switch (code) {
    case 'ENGINE_NOT_FOUND':
      if (os === 'darwin')
        return { textKey: 'darwin', command: 'brew install colima docker && colima start' }
      if (os === 'linux') {
        return {
          textKey: 'linux',
          command: 'sudo apt install docker.io && sudo systemctl enable --now docker'
        }
      }
      return { textKey: 'win32', command: 'wsl -d Ubuntu -- sudo apt install -y docker.io' }
    case 'COLIMA_STOPPED':
      return { textKey: 'colima', command: 'colima start' }
    case 'DAEMON_NOT_RUNNING':
      return { textKey: 'daemon', command: os === 'linux' ? 'sudo systemctl start docker' : null }
    case 'PERMISSION_DENIED':
      return { textKey: 'permission', command: 'sudo usermod -aG docker $USER' }
    case 'WSL_NOT_INSTALLED':
      return { textKey: 'win32', command: 'wsl --install -d Ubuntu' }
    case 'WSL_NOT_RUNNING':
      return { textKey: 'wslDistro', command: 'wsl --install -d Ubuntu' }
    default:
      return null
  }
}
