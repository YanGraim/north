import type { AppLocale } from '@shared/ipc'

type Copy = { message: string; detail: string; allow: string; refuse: string }

const COPY: Record<AppLocale, Copy> = {
  'pt-BR': {
    message: 'A West quer se conectar ao North',
    detail:
      'Código: {{code}}\n\nPermita só se você acabou de clicar em Conectar na West e se ela mostra este mesmo código.\n\nA West vai ver os nomes dos seus clientes, servidores SSH e workflows, deste computador e das organizações em que você entrou. Endereços, usuários e senhas não são enviados.\n\nEla também pode pedir para abrir um servidor aqui no North. Workflow só roda se você confirmar no North.\n\nPara desfazer: Ajustes → Inicialização → West.',
    allow: 'Permitir',
    refuse: 'Recusar'
  },
  en: {
    message: 'West wants to connect to North',
    detail:
      'Code: {{code}}\n\nAllow it only if you just clicked Connect in West and it shows this same code.\n\nWest will see the names of your clients, SSH servers and workflows, from this computer and from the organizations you are signed in to. Addresses, users and passwords are not sent.\n\nIt can also ask to open a server here in North. A workflow only runs if you confirm it in North.\n\nTo undo it: Settings → Startup → West.',
    allow: 'Allow',
    refuse: 'Refuse'
  },
  es: {
    message: 'West quiere conectarse a North',
    detail:
      'Código: {{code}}\n\nPermítelo solo si acabas de hacer clic en Conectar en West y si muestra este mismo código.\n\nWest verá los nombres de tus clientes, servidores SSH y workflows, de este equipo y de las organizaciones en las que iniciaste sesión. Las direcciones, usuarios y contraseñas no se envían.\n\nTambién puede pedir abrir un servidor aquí en North. Un workflow solo se ejecuta si lo confirmas en North.\n\nPara deshacerlo: Ajustes → Inicio → West.',
    allow: 'Permitir',
    refuse: 'Rechazar'
  }
}

export function westLinkCopy(locale: AppLocale, code: string): Copy {
  const copy = COPY[locale]
  return { ...copy, detail: copy.detail.replace('{{code}}', code) }
}
