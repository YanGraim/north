# ADR 0026 — Ligação com a IDE West

- **Status:** Proposto
- **Data:** 2026-12-29
- **Origem:** usar na West os clientes, servidores e workflows do North

## Contexto

A West organiza repositórios por cliente, e esses clientes já existem no North. Quem está no código também precisa chegar ao servidor do projeto sem procurar em outro app. É uma superfície nova: outro programa passa a pedir dados e ações ao main.

Restrições: segredos só no main via vault ([docs/06-seguranca.md](../06-seguranca.md)); nada exposto à rede; dados de organização não são copiados para o disco ([ADR 0018](./0018-north-server-workspaces.md)).

## Decisões

1. **Canal do sistema, sem porta de rede.** O main escuta em um *named pipe* no Windows e em um *socket* local (`~/.north-west/link.sock`) no macOS e no Linux. Nenhum outro computador alcança o canal. A pasta do socket só abre para o próprio usuário (`0700`); se ela for de outra pessoa ou um link simbólico, o North não escuta.
2. **Autorização explícita.** O canal pode ser aberto por qualquer programa do usuário, então abrir não dá direito a nada. Na primeira vez, North e West trocam chaves X25519 e mostram o mesmo código de 6 dígitos. O usuário permite em uma caixa do sistema, com **Recusar** como padrão. A West se compromete com a chave dela antes de ver a do North, para ninguém testar chaves até o código coincidir.
3. **Conversas seladas.** A chave combinada nunca passa pelo canal. Cada conversa deriva chaves próprias (HKDF) e sela as mensagens com AES-256-GCM. Mensagem alterada, repetida ou de quem não tem a chave não abre. Isso também impede que um programa se passe pelo North quando ele está fechado.
4. **Pedidos fixos.** Um pedido novo exige revisar este ADR. Não há campo para comando, endereço ou texto livre:

   | Pedido | O que acontece |
   |---|---|
   | `clients` | Workspaces e clientes: id, nome e cor |
   | `servers` | Conexões SSH de um cliente: id, nome, ambiente, grupo e os nomes dos workflows |
   | `open` | O North vem para a frente e abre a sessão SSH, como em um clique nele |
   | `run` | O North mostra o workflow, o servidor e os campos, e espera a pessoa |
   | `forget` | Desfaz a ligação |

   Endereço, porta, usuário, anotações, variáveis, passos do workflow e credenciais não saem.
5. **Workflow só com confirmação no North.** O diálogo aparece mesmo quando o workflow não tem campos. A West não envia valores e não recebe o resultado. O main guarda um pedido por vez, por até 60 s, e responde `busy` aos outros.
6. **Organizações sem cópia no disco.** A leitura usa a sessão da pessoa e não troca o workspace da tela; o servidor filtra pelo acesso dela. A West mostra os nomes enquanto está aberta e grava só os ids do vínculo. O nome do cliente na West é escrito pela pessoa. Com o acesso cortado, a próxima consulta já vem vazia ou recusada.
7. **Uma West por vez, e desfazer é imediato.** A chave fica no vault. Ajustes → Inicialização → West → **Desconectar** a apaga, e a próxima pergunta já é recusada.
8. **Limites.** Mensagens de até 4 KB, 8 conversas simultâneas, 10 s de espera por resposta, um pedido de autorização por vez e 30 s de pausa depois de uma recusa.

## Alternativas consideradas

- **HTTP em `127.0.0.1`:** páginas da web conseguem chamar portas locais, e qualquer usuário do computador alcança a porta.
- **Links `north://`:** bons para abrir uma tela, mas não devolvem dados nem provam quem pediu.
- **A West ler o SQLite do North:** prende a West ao schema e passa por cima da autorização.

## Consequências

- Novo módulo `src/main/west-link/` e canais `west-link:get`, `remove`, `take` e `requested`. `WestRequests` atende os pedidos na tela. `channel.ts` tem uma cópia igual na West: mudar um exige mudar o outro e a versão do protocolo.
- Um programa malicioso rodando como o mesmo usuário continua fora do que o North consegue barrar; este canal não dá a ele nada além do que já alcançaria.
- Uma West autorizada consegue abrir sessões SSH sem outra pergunta, mas não escreve nelas nem lê a saída.
- O id de uma organização, que a West grava, deriva do nome dela.
- O North precisa estar aberto para a West atualizar a lista. Para a West conseguir abri-lo no Linux, o North grava em `userData/app-path` onde o AppImage dele está.
- Socket que sobrou de um North que travou é trocado na próxima abertura, só depois de conferir que ninguém responde nele.
- No Linux sem chaveiro do sistema, nenhum dos dois grava a chave: a ligação vale até um deles fechar.
