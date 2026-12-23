# web-video-presentation

Ferramenta para transformar um texto (roteiro, aula, artigo, apresentação de projeto)
em uma apresentação 16:9 que avança clique a clique, pronta para gravar a tela e virar vídeo.

## Como usar

Peça ao Claude: "Transforma este texto em apresentação em vídeo" e mande o texto
(e, se quiser, imagens do projeto). O Claude monta a apresentação a partir desta pasta.

- Narração com voz (MiniMax / OpenAI etc.) é opcional e precisa de chave paga. Vem desligada.

## Créditos

Original: [ConardLi/garden-skills](https://github.com/ConardLi/garden-skills/tree/main/skills/web-video-presentation)
(commit bd5d426), licença MIT, ver `LICENSE`. Copiado sem alterações, só com este LEIA-ME adicionado.

## Teste (23/12/2026)

Projeto de exemplo criado com `bash scripts/scaffold.sh presentation` (tema midnight-press):
typecheck e `npm run build` passaram (create-vite 9.4.2, Vite 8.4.5, Node 22).
Atenção: passe o destino como caminho relativo; com caminho absoluto o create-vite 9 cria a pasta no lugar errado.
