# HausMate

[English](../README.md) · [Português](README.pt.md) · [Deutsch](README.de.md) · **Español**

Una app web ligera para quienes comparten casa: quién limpia qué, quién saca la basura, quién pagó el papel higiénico y si la fiesta del sábado les parece bien a todos.

Ábrela en el navegador o ponla en la pantalla de inicio. Los compañeros entran con un enlace y solo escriben su nombre. Sin contraseña, sin correo y sin tienda de aplicaciones.

![Inicio, basura, compras y fiestas en el móvil](screens.png)

## Qué hace

- **Lo que toca hacer, primero.** La app se abre con tu propia lista: qué limpiar y para cuándo, qué fiesta espera tu respuesta, qué cubos te tocan y a quién pagar. Casi todo se resuelve ahí mismo con un toque. Lo que depende de los demás aparece debajo.
- **Plan de limpieza.** Elige los lugares, cada cuánto y quiénes se turnan. Cuando alguien termina, el turno avanza. Se puede añadir una foto, y los demás pueden confirmar la tarea o reabrirla.
- **Basura.** Un toque en "La saqué yo". Cada cubo muestra a quién le toca y quién lo sacó la última vez.
- **Productos y gastos compartidos.** Marca lo que se está acabando. Quien lo compra escribe el precio, y se divide entre las personas elegidas. La app sugiere quién paga a quién para ajustar cuentas.
- **Fiestas.** Avisa con fecha, hora y número de invitados. Cada persona dice sí o no y puede comentar.
- **Claro y oscuro.** La app sigue al dispositivo, o cada persona elige lo que prefiere.
- **Seis idiomas.** Español, inglés, portugués, alemán, canarés y bengalí a la vez en la misma casa. Si Ana elige "Papel higiênico" en la lista, Ben ve "Klopapier".

### Reglas de la casa

- **Ayudar no te cuesta el turno.** Si sacas la basura por Ben, le sigue tocando a Ben.
- **Quien llega entra solo en la rotación**, salvo que la tarea sea solo de algunas personas.
- **Las fotos** pueden estar desactivadas, ser opcionales (lo normal) u obligatorias en cada casa. Se borran después de 30 días.
- **Las fiestas** necesitan el sí de todos (lo normal) o de más de la mitad. Si cambia el plan, se pregunta otra vez a todos.
- **Quien se muda** pasa sus turnos a la siguiente persona. Las deudas abiertas siguen visibles.

## Cómo probarla

Necesitas [Node.js](https://nodejs.org) 22.19 o más nuevo.

```sh
npm install
npm run dev
```

Para publicarla y entender cómo está hecho el código, mira el [README en inglés](../README.md#put-it-online).
