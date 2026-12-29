# ADR 0027 — Instalar a West pelo North

- **Status:** Proposto
- **Data:** 2026-12-29
- **Origem:** quem clica em **West** sem ter a IDE precisava sair do North, escolher o arquivo no GitHub e instalar

## Contexto

O botão West abria a página de versões quando a IDE não estava instalada, e só a reconhecia no Windows. A West agora também é publicada para Mac e Linux. Baixar e executar um programa é uma superfície nova de rede e de segurança no main.

## Decisões

1. **A pessoa confirma antes.** O diálogo mostra versão, tamanho, origem e que a West não tem assinatura digital. Nada é baixado antes disso.
2. **Origem fixa no main.** Só `github.com/juancarlo99/west-releases`, por HTTPS. O renderer pede "instale o que foi oferecido" e não envia URL, versão nem caminho.
3. **Conferência antes de executar.** O nome precisa seguir o padrão do sistema; tamanho e SHA-512 precisam ser os do `latest*.yml` da versão. O download para se passar do tamanho.
4. **Instalação só do usuário, sem shell e sem administrador:**

   | Sistema | O que acontece |
   |---|---|
   | Windows x64 | Instalador NSIS em modo silencioso (`/S`) |
   | macOS arm64 | Descompacta o `.zip`, confere `codesign` e o id do app, e move para `/Applications` ou `~/Applications` |
   | Linux x64 | Copia o AppImage para `~/.local/share/west/West.AppImage` |

   Outros computadores, ou sem internet: abre a página, como antes.
5. **Como achar a West.** Windows: pasta do instalador. macOS: as duas pastas de aplicativos. Linux: o caminho acima ou o que a própria West grava em `~/.config/West/app-path` ao abrir (a partir da 0.0.15). Só vale caminho absoluto de um `.AppImage` que existe.
6. **Uma instalação por vez.** Dá para cancelar durante o download; a instalação em si vai até o fim.

## Alternativas consideradas

- **Baixar pelo navegador:** menos código, mas a pessoa ainda sai do North e precisa abrir o arquivo.
- **Levar a West dentro do instalador do North:** soma mais de 200 MB para quem não usa a IDE e prende uma versão à outra.

## Consequências

- O SHA-512 vem do mesmo repositório que o arquivo. Protege contra download corrompido, não contra quem controlar a conta que publica a West. Isso só melhora com assinatura digital.
- Arquivo baixado pelo North não recebe a marca de "veio da internet" do Windows e do macOS, então SmartScreen e Gatekeeper não perguntam de novo. A confirmação do North e as conferências acima ficam no lugar dessa pergunta.
- Mudar o nome dos arquivos ou o repositório da West exige mudar `src/main/west-install.ts`.
