# HausMate

[English](../README.md) · **Português** · [Deutsch](README.de.md) · [Español](README.es.md)

Um app web leve para quem divide a casa: quem limpa o quê, quem leva o lixo, quem pagou o papel higiênico e se a festa de sábado está liberada.

Abra no navegador ou coloque na tela inicial. Os moradores entram por um link e só digitam o nome. Não tem senha, e-mail nem loja de aplicativos.

![Início, lixo, compras e festas no celular](screens.png)

## O que ele faz

- **O que fazer, logo de cara.** O app abre com a sua lista: o que limpar e até quando, qual festa espera a sua resposta, quais lixeiras são suas e a quem pagar. Quase tudo se resolve com um toque ali mesmo. O que depende dos outros vem logo abaixo.
- **Plano de limpeza.** Escolha os locais, a frequência e quem entra no rodízio. Quando alguém termina, a vez passa adiante. Dá para mandar uma foto, e os outros podem confirmar ou reabrir a tarefa.
- **Lixo.** Um toque em "Levei o lixo". Cada lixeira mostra de quem é a vez e quem levou por último.
- **Produtos e gastos divididos.** Marque o que está acabando. Quem compra digita o valor, e ele é dividido entre as pessoas escolhidas. O app sugere quem paga a quem para acertar as contas.
- **Festas.** Avise com data, horário e número de convidados. Cada morador aprova ou reprova e pode comentar.
- **Claro e escuro.** O app segue o aparelho, ou cada pessoa escolhe o que prefere.
- **Seis idiomas.** Português, inglês, alemão, espanhol, canarês e bengali ao mesmo tempo na mesma casa. Se a Ana escolhe "Papel higiênico" na lista, o Ben vê "Klopapier".

### Regras da casa

- **Ajudar não custa a sua vez.** Se você leva o lixo no lugar do Ben, a vez continua sendo dele.
- **Quem chega entra no rodízio sozinho**, a não ser que a tarefa seja só de algumas pessoas.
- **Fotos** podem ser desligadas, opcionais (o padrão) ou obrigatórias em cada casa. Elas são apagadas depois de 30 dias.
- **Festas** precisam do sim de todo mundo (o padrão) ou de mais da metade. Se o plano muda, todo mundo responde de novo.
- **Quem sai da casa** passa as tarefas para a próxima pessoa. As dívidas em aberto continuam visíveis.

## Como rodar

Você precisa do [Node.js](https://nodejs.org) 22.19 ou mais novo.

```sh
npm install
npm run dev
```

Para colocar no ar e entender como o código funciona, veja o [README em inglês](../README.md#put-it-online).
