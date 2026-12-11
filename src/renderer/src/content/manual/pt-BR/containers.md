# Containers

A tela **Containers** mostra os containers Docker da sua máquina sem abrir o Docker Desktop. O North usa o motor que já está instalado e não instala nada sozinho.

## Motores suportados

- **macOS:** Colima (recomendado, leve), OrbStack ou Docker Desktop. O North procura os sockets nessa ordem e respeita `DOCKER_HOST`.
- **Linux:** Docker nativo (`/var/run/docker.sock`) ou rootless.
- **Windows:** Docker Desktop, ou Docker dentro do WSL2 (o North chama `wsl -e docker`).

Sem motor, a tela explica como instalar no seu sistema e mostra o comando para copiar. Motor parado, Colima parado, WSL sem distribuição ou socket sem permissão também têm aviso próprio. Depois de corrigir, clique em **Verificar de novo**.

## Lista

Os containers aparecem agrupados pelo projeto do Docker Compose; os que não são de um projeto ficam em **Avulsos**. Cada linha mostra estado, imagem, portas publicadas, CPU e memória (atualizadas a cada 3 segundos enquanto a tela está aberta) e o limite de memória.

## Ações

No menu **⋯** de cada container: **Iniciar**, **Parar**, **Reiniciar**, **Logs**, **Limite de memória…** e **Remover** (só com o container parado; pede confirmação). Enquanto uma ação roda, o menu daquele container fica bloqueado.

- **Logs:** abre ao lado as últimas 500 linhas e acompanha ao vivo. Rolar para cima pausa o acompanhamento. Fechar o painel encerra a leitura.
- **Limite de memória:** em MiB (de 6 MiB a 1 TiB). Vale na hora, sem recriar o container.

## Limpeza

Containers parados há mais de 7 dias aparecem em **Parados há mais de 7 dias**. **Remover todos** apaga esses containers; imagens e volumes nomeados ficam.
