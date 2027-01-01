# Repertório no Tom

[![Publicar](https://github.com/rcjrpaulo/repertorio-no-tom/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/rcjrpaulo/repertorio-no-tom/actions/workflows/deploy.yml)

**Acesse o site: [rcjrpaulo.github.io/repertorio-no-tom](https://rcjrpaulo.github.io/repertorio-no-tom/)**

Pasta de cifras e repertórios para quem toca em bar, casamento e igreja, e para quem dá aula. A pessoa cola as próprias cifras, muda o tom, guarda o tom de cada cantor, monta o show pelo tempo e toca em um modo palco de fundo preto, sem internet.

O app não traz nem busca letras: música tem dono, e a Lei 9.610/1998 está explicada no site.

## Destaques técnicos

- **Motor de acordes próprio**: reconhece notação brasileira e internacional, separa acorde de palavra ("E" e "Em" também são português) e escolhe a grafia pelo grau do tom de chegada. Em Dó sai Bb, não A#.
- **Acorde preso à sílaba**: a tela e o PDF desenham as mesmas células, então o alinhamento resiste a qualquer letra, quebra de linha e fonte. O teste no Chrome mede a distância em pixels.
- **PDF sem biblioteca**, com a maior letra que faz a lista do show caber em uma folha.
- **Modo palco**: rolagem calculada pela duração, metrônomo no relógio do Web Audio, Screen Wake Lock e pedal Bluetooth que se comporta como teclado.
- **Funciona sem internet**, com service worker, e não faz nenhuma requisição a terceiros. O teste de ponta a ponta falha se alguma sair do site.
- **Sem framework e sem dependência em produção**. Regras em funções puras, cobertura mínima de 99% e valores calculados à mão.

**Stack:** JavaScript (módulos ES), Node 22, `node:test`, c8, jsdom, puppeteer-core, ESLint, Prettier, GitHub Actions, GitHub Pages e Kotlin no pacote Android.

## Telas

[![Página inicial](docs/screenshots/home.png)](https://rcjrpaulo.github.io/repertorio-no-tom/)

| Modo palco | Tom por cantor | Repertório com tempo | Lista em PDF |
| :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/stage.png" alt="Cifra em letra grande no fundo preto, com botões Anterior e Próxima" height="360"> | <img src="docs/screenshots/song.png" alt="Música no tom da cantora, com capotraste na terceira casa" height="360"> | <img src="docs/screenshots/setlist.png" alt="Lista de músicas com blocos, intervalo e tempo total" height="360"> | <img src="docs/screenshots/pdf.png" alt="PDF com nomes e tons em letra grande" height="360"> |

As músicas dos prints foram escritas para o app ou estão em domínio público.

## Como rodar

Precisa de Node 22 ou mais novo.

```bash
npm ci
npm test          # regras e telas
npm run coverage  # os mesmos testes; falha abaixo de 99%
npm run build     # gera o site em dist/
npm run check     # confere links, SEO e CSP
npm run serve     # abre em http://localhost:8209/repertorio-no-tom/
npm run e2e       # Chrome de verdade (SHOTS=pasta guarda as capturas)
npm run images    # redesenha ícones e imagens, se a marca mudar
```

## Como publicar

1. Crie o repositório `repertorio-no-tom` no GitHub e envie a branch `main`.
2. Em **Settings → Pages**, escolha **Source: GitHub Actions**. Cada push na `main` publica.

Domínio próprio, VPS e Play Store estão em [docs/PUBLISHING.md](docs/PUBLISHING.md). Os textos da loja estão em [docs/play-store/listing.md](docs/play-store/listing.md).

## Como ligar a venda

A venda vem desligada, e com ela desligada tudo é liberado. Para ligar, preencha em `site.config.json`: `contactEmail`, `seller` (nome, documento e endereço, exigidos pelo Decreto 7.962/2013) e `pix` ou `checkoutUrl`. O preço é R$ 24,90, pagamento único. A versão gratuita passa a guardar 20 músicas; o que já existe continua acessível. O passo a passo, com a criação da chave de cada comprador, está em [docs/PUBLISHING.md](docs/PUBLISHING.md).

## Manutenção

- Não há tabela anual para atualizar. Confira de vez em quando os links do guia de direito autoral.
- Regras e fontes: [docs/agents/domain.md](docs/agents/domain.md). Decisões e pendências: [NOTES.md](NOTES.md).
- Guia para pessoas e agentes de IA: [AGENTS.md](AGENTS.md).
- Nunca inclua letra ou cifra protegida em código, teste, guia ou captura.
