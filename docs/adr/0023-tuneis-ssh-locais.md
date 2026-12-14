# ADR 0023 — Túneis SSH locais (encaminhamento de porta)

- **Status:** Aceito
- **Data:** 2026-12-14
- **Origem:** aba **Túneis** da página do servidor no design v2 (quadro NServidor)

## Contexto

Quem opera servidores abre túneis o tempo todo: um banco que só escuta em `127.0.0.1` no servidor, um painel interno, uma porta atrás do firewall. Hoje isso exige um `ssh -L` no terminal, fora do North. É uma superfície de rede nova: o main passa a abrir uma porta TCP na máquina do usuário e a repassar o tráfego pelo SSH.

Restrições de [docs/06-seguranca.md](../06-seguranca.md): segredos só no main via vault; nada exposto à rede sem pedido explícito; verificação de chave do host igual à das sessões.

## Decisões

1. **Só encaminhamento local (`-L`).** Porta local → `host:porta` vista a partir do servidor. Sem `-R` (expõe a máquina do usuário) e sem SOCKS (`-D`) nesta fase.
2. **Escuta só em `127.0.0.1`.** O endereço de escuta não é configurável; nenhum outro computador da rede alcança o túnel.
3. **Mesma conexão SSH das sessões.** `buildSshConnectConfig` com credencial do vault, chave do host confirmada pelo mesmo diálogo/known_hosts das sessões e a mesma reserva de VPN (`prepareFollowVpn`). Um cliente SSH por túnel ativo; `forwardOut` por conexão TCP recebida.
4. **Portas validadas no main.** Local 1024–65535 (sem privilégio); remota 1–65535; host remoto sem espaço e com no máximo 253 caracteres. Porta local ocupada vira o código `PORT_IN_USE`.
5. **Túnel vive enquanto o app estiver aberto.** Parar, cair o SSH ou fechar o North encerra o servidor TCP e todas as conexões. Nada é reaberto sozinho na próxima inicialização.
6. **Definições salvas no computador, não no banco.** A lista de túneis de cada servidor (nome, portas, host) fica no `localStorage` do renderer: não contém segredos e não muda o schema. O estado ativo vem do main (`tunnels:list`).

## Alternativas consideradas

- **Chamar o `ssh` do sistema:** depende do OpenSSH instalado (Windows nem sempre tem), não usa o vault nem o diálogo de chave do host.
- **Escutar em `0.0.0.0` opcionalmente:** abre a máquina do usuário para a rede local; fica fora até haver pedido claro.
- **Persistir túneis no SQLite e reabrir no início:** mais estado e conexões automáticas a servidores sem ação do usuário.

## Consequências

- Novo serviço `TunnelService` no main e canais `tunnels:start`, `tunnels:stop`, `tunnels:list`.
- Cada túnel ativo mantém uma conexão SSH aberta até ser parado.
- `docs/06-seguranca.md` ganha a regra de escuta só em loopback.
