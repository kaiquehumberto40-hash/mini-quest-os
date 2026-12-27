# Mini Quest OS Ultimate

Sistema de realidade mista para iPhone + VR Box, direto no Safari. Three.js, MediaPipe e nada para compilar.

## Rodar no PC

```
npm start        # http://localhost:8090
npm test
```

Em um clone novo, antes de tudo: `npm ci` e `npm run vendor` (baixa o motor e o modelo das mãos, 22 MB, que ficam fora do git).

## Publicar no GitHub Pages

Cada push na `main` roda os testes e publica sozinho (`.github/workflows/pages.yml`). Ao mudar algo, troque `VERSION` em `sw.js`.

## Usar no iPhone

- **Entrar**: câmera, mãos e tela inteira. Aceite câmera e movimento.
- **Entrar com VR Box**: duas imagens. Deite o iPhone e ajuste a lente em Ajustes › VR Box.
- **Só toque**: sem câmera.
- Compartilhar › Adicionar à Tela de Início tira a barra do Safari.

| Gesto | O que faz |
|---|---|
| Pinça rápida | Clica |
| Pinça e arrasta | Move janela, objeto ou atalho |
| Mão fechada sobre objeto | Pega |
| Duas mãos em pinça | Aumenta, diminui e gira |
| Dedo apontado ou olhar parado | Clica depois de 1 s |
| Palma para você + pinça segurada | Volta ao início |

## O que o iPhone não permite

| Limite | O que o sistema faz |
|---|---|
| Safari sem WebXR e sem mapeamento do ambiente | Usa o giroscópio: sente a rotação da cabeça, não o caminhar. Objetos ficam presos à direção, não aos móveis |
| Uma câmera só, sem sensor de profundidade | Estima a distância da mão pelo tamanho dela na imagem |
| Sites de fora não podem ser desenhados no 3D em duas imagens | Wikipédia nativa em VR; outros sites na tela normal ou no Safari |
| Netflix, YouTube etc. são protegidos | Cinema toca seus vídeos e links MP4 diretos |
| Arquivos, abas e som exigem toque real | O sistema avisa e espera um toque |

## Pastas

- `js/core`: motor, câmera, cabeça, áudio, ponteiros, ajustes
- `js/hands`: rastreamento, gestos, filtros e modelo 3D das mãos
- `js/ui`: janelas, dock, tela inicial, teclado
- `js/apps`, `js/games`, `js/worlds`: um arquivo por app, jogo e ambiente
- `tools/fake*.js`: mão e câmera simuladas, só para testes

Novo app: crie o arquivo em `js/apps/` e adicione uma linha em `js/apps/registry.js`.
