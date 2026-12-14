## Nova interface

- **Histórico novo:** cada linha mostra horário, cliente, item, o que houve e o resultado, com filtro **Hoje / 7 dias / 30 dias / Tudo**
- **Ajustes com menu de seções:** o menu à esquerda leva direto a Perfil, Aparência, Terminal, Atualizações e às outras seções
- **Telas mais organizadas:** detalhes de conexão e de acesso, VPN, Início, Histórico e Configurações usam a largura toda, com cartões alinhados; status de ok e falha com a mesma cor em todo o app; menu da VPN no topo mostra quantas estão conectadas e o endereço de cada uma
- **Painel de clientes:** workspace no topo, busca em tudo, **Atalhos** com **⌘1** a **⌘9**, **Em uso agora** com os clientes que têm sessão aberta e a VPN conectada no rodapé
- **Página do cliente:** abas por ambiente, **Continuar** com os últimos itens, tabela separada em servidores, bancos, APIs e acessos, e ao lado o que precisa de atenção, as notas e a atividade
- **Detalhes em página cheia:** servidor e acesso abrem no lugar da lista; **Esc** volta
- **Sessões em cartões:** uma, lado a lado, uma em cima da outra ou grade de até quatro, com cliente, ambiente, pasta, tamanho e tempo conectado em cada uma
- **Digitar em todas:** repete o que você digita nas sessões na tela; fica bloqueado quando uma delas é de produção
- **Nova seção APIs** na barra lateral para as coleções; o terminal local agora fica no **+** da barra de abas

- **Prompt destacado no terminal:** cada linha como `root@servidor:~#` ganha uma faixa colorida, para achar onde começa cada comando no meio de muita saída

- **Containers renovado:** lista com filtro Rodando/Parados e, ao lado, gráficos de memória e CPU, limite e logs do container escolhido
- **VPN em um clique:** cada VPN da lista mostra o estado e tem Conectar/Desligar na própria linha

- **Interface padronizada:** botões com tamanhos fixos, destaque ao passar o mouse em todos os menus e itens clicáveis, e as telas de configuração (como a da VPN) em cartões organizados

Veja o capítulo [Visão geral](overview) no manual.

## Containers

- **Tela Containers:** veja e controle os containers Docker da sua máquina (Colima, OrbStack, Docker Desktop, Docker nativo ou no WSL) agrupados por projeto Compose, com CPU/memória ao vivo, logs, limite de memória e limpeza dos parados há mais de 7 dias

Veja o capítulo [Containers](containers) no manual.
