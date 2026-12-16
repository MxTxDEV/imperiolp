# Modelos de planta a partir do PDF do magicplan

Gera `server/dados/modelos-planta.json` e as imagens `server/dados/modelos-planta/NN.jpg` (a galeria de modelos do editor).
Precisa de Python 3 com `pymupdf`, `numpy` e `pillow` (`pip install pymupdf numpy pillow`) — só para gerar; o sistema não usa Python.

```sh
python3 tools/modelos-planta/extrai.py Projeto_1_Sketch.pdf > /tmp/bruto.json        # paredes, janelas, arcos de porta e nomes, em metros
node tools/modelos-planta/montar.js /tmp/bruto.json /tmp/plantas.json               # liga as paredes, põe portas/janelas/aberturas, confere no motor
python3 tools/modelos-planta/gerar.py Projeto_1_Sketch.pdf /tmp/plantas.json server/dados
```

Como lê: no PDF do magicplan as paredes são áreas pretas, as janelas retângulos brancos finos entre paredes, as portas arcos
e as paredes finas linhas pretas de 0,45 pt. A escala vem da barra de 8 m do rodapé (1:189). Cada "Piso" do PDF é uma planta
(no Projeto 1 são 38 casas diferentes, cada uma de 1 andar). Altura de parede 2,80 m, porta 2,10 m e janela 1,20/1,00 m são
padrão de mercado (o PDF não traz alturas); o trecho aberto entre duas paredes alinhadas vira "Abertura" para o cômodo fechar.
