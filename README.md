# feitopracaber.com.br
site feitopracaber.com.br

## Preparar ambiente e gerar as logos

Execute o setup na raiz do repositório. Ele cria `.venv` com Python 3.12 e instala as dependências de `requirements.txt` (usa `uv` se estiver instalado; caso contrário, usa `python3.12`):

```sh
./setup.sh
```

No macOS, instale também a biblioteca nativa Cairo, necessária pelo CairoSVG:

```sh
brew install cairo
```

Execute o gerador a partir da pasta da logo:

```sh
cd assets/logo
DYLD_FALLBACK_LIBRARY_PATH="$(brew --prefix cairo)/lib${DYLD_FALLBACK_LIBRARY_PATH:+:$DYLD_FALLBACK_LIBRARY_PATH}" ../../.venv/bin/python main.py
```

Os arquivos SVG e PNG serão salvos em `assets/logo/saida_logo/`. O script baixa a fonte Nunito na primeira execução; se não conseguir, gera a logo usando fontes do sistema.

## Site institucional

O site é estático e não precisa de etapa de build. Para testar localmente, inicie o servidor na raiz do repositório:

```sh
python3 -m http.server 8000
```

Abra `http://localhost:8000` no navegador. Antes de publicar, configure `whatsappNumber` em formato internacional (somente dígitos: código do país + DDD + telefone), `email` e os perfis sociais disponíveis em `js/config.js`. O número de WhatsApp está vazio por padrão, então o envio fica inativo até cadastrar o número real.

O configurador inicial recebe medidas da peça em centímetros e permite editar as divisões na planta 2D. Ao avançar para `confirmar.html`, a pessoa escolhe entre informar o tamanho final da caixa ou o espaço interno da gaveta; no segundo modo, define a folga total lateral (padrão: 0,4 cm, dividida entre os dois lados) e a folga superior (padrão: 0,2 cm). A etapa de confirmação mostra uma renderização paramétrica interativa em canvas, com rotação, inclinação, zoom e tampa articulada; ela ajuda a comparar proporções, mas não é um CAD de fabricação. Também mostra uma faixa de preço preliminar calculada a partir do material, volume estimado, tempo de impressão e parâmetros em `js/config.js`. Esses valores são apenas exemplos e precisam ser substituídos por custos reais antes de qualquer divulgação comercial.

Depois de confirmar as medidas, a pessoa informa nome e endereço de entrega. O botão final abre o WhatsApp configurado com os dados do cliente, medidas, divisórias, cores e estimativa pré-preenchidos. O site não envia a mensagem sozinho nem armazena os dados: a pessoa revisa e envia pelo WhatsApp, onde serão combinados valor final, frete e prazo.
