# Organização

O inventário segue uma hierarquia explícita:

1. **Cliente** — empresa ou conta que você atende
2. **Ambiente** — produção, staging, lab, etc.
3. **Grupo** — agrupamento lógico (região, stack, time)
4. **Itens** — conexões e acessos dentro do grupo

Na **sidebar**, expanda cliente → ambiente → grupo para ver cada conexão e acesso como folha. O clique abre o item no painel do meio (deep link na URL). Ícones de banco usam a marca da engine quando não há ícone customizado.

## Conexões vs acessos

| Tipo | Para quê |
| --- | --- |
| **Conexão** | Servidor remoto com sessão (SSH, RDP, VNC, SFTP, FTP, Telnet, Serial) |
| **Acesso** | Credencial de banco, login de portal ou outro segredo — **sem** sessão remota |

Pense em conexões como “como entro no host” e acessos como “o que uso para autenticar em serviços”.

No cadastro de cliente, ambiente, conexão, acesso e tag, dá para digitar um hexadecimal, abrir o seletor de cor do sistema ou reutilizar até 10 cores personalizadas guardadas neste computador.

## Workflows

O **grupo** é o dono dos workflows e das variáveis de projeto. A execução aponta para uma conexão (alvo); credenciais nunca ficam no workflow — só na bolsa de secrets da conexão.

## Atualizar o servidor

Admins veem em **Ajustes → Você em <organização>** a versão do North Server e, quando sai uma release nova, o botão **Atualizar**. Ao confirmar, o servidor:

1. faz backup do banco;
2. baixa a versão nova (tenta de novo se a rede cair);
3. reinicia a API (fora do ar por alguns segundos) e confere se ela subiu.

Se a versão nova não subir, o servidor volta sozinho para a anterior, com o banco de antes, e o motivo aparece em Ajustes. Membros não veem esse bloco, e cada atualização fica na auditoria.

Se aparecer "A atualização automática não está instalada", o servidor ainda precisa do container `north-updater`: quem administra o VPS instala uma vez (passo a passo em `server/deploy/README.md`).
