# Box das Peruanas · como colocar o site no ar

O site é estático e fica hospedado de graça no **Render**. Os dados ficam no **Firebase**, no plano Spark, que é gratuito e não pede cartão: produtos, banners, Pix, pedidos, comprovantes e a senha do painel.

Enquanto o `firebase-config.js` estiver com `COLE_AQUI`, o site abre em **modo demonstração**: tudo fica só no navegador e a senha do painel é `1234`.

---

## 1. Firebase

1. Com o Gmail da loja, entre em https://console.firebase.google.com e crie o projeto **box-das-peruana**. O Google Analytics não é necessário.
2. Crie o usuário do painel:
   - Vá em **Authentication › Começar › E-mail/senha › Ativar**.
   - Na aba **Users**, toque em **Adicionar usuário**.
   - E-mail: `painel@boxdasperuana.app`.
   - Senha: a senha da área do lojista, com **pelo menos 8 caracteres**. Combine com o cliente.
3. Crie o banco de dados:
   - Vá em **Firestore Database › Criar banco de dados**.
   - Local: `southamerica-east1` (São Paulo).
   - Comece no **modo de produção**.
4. Configure as regras:
   - Na aba **Regras**, apague tudo e cole o conteúdo do arquivo `firestore.rules`.
   - Toque em **Publicar**.
5. Ligue o site ao Firebase:
   - Vá em **Configurações do projeto › Seus apps** e toque no ícone **</>** (Web).
   - Registre o app com o nome "site".
   - Copie o `firebaseConfig` e cole no arquivo `firebase-config.js`, no lugar dos campos com `COLE_AQUI`.
6. Em **Authentication › Settings › Domínios autorizados**, adicione o endereço do Render (`box-das-peruana.onrender.com`) e o domínio próprio, se houver.
7. Em **Configurações do projeto › Usuários e permissões**, adicione a Crea7or como proprietária.

> **Não** use o Firebase Storage, porque ele exige o plano pago. As fotos e os comprovantes já são guardados no Firestore.

## 2. GitHub e Render

1. Na conta **crea7ormkt** do GitHub, crie o repositório `box-das-peruana` e envie **todo o conteúdo desta pasta**.
2. No Render, crie um **New › Static Site** ligado a esse repositório:
   - Build command: deixe vazio.
   - Publish directory: `.`
3. Quando terminar, o site abre em `https://box-das-peruana.onrender.com`. Se a loja tiver domínio próprio, ligue em **Settings › Custom Domains**.

## 3. Área do lojista

- Para abrir, escreva `#painel` no fim do endereço, por exemplo `https://box-das-peruana.onrender.com/#painel`. Também abre tocando 5 vezes rápido no "©" do rodapé.
- Entre com a senha do usuário do painel.
- Depois de mexer em produtos, banners, Pix, frete ou pop-up, toque em **Salvar no site**. Vale na hora para todos os clientes.
- Para trocar a senha, use a aba **Senha**. Ela pede pelo menos 8 caracteres, e quem estiver conectado em outro aparelho precisa entrar de novo.
- Muitas senhas erradas seguidas fazem o Firebase bloquear novas tentativas por alguns minutos.
- **Esqueceu a senha?** Quem montou o site muda em Firebase › Authentication › Users › ⋮ › Redefinir senha.

## 4. Pedidos e comprovantes do Pix

- Todo pedido feito no site fica salvo e aparece na aba **Pedidos**, com o status: novo, comprovante enviado, pago, enviado, entregue ou cancelado.
- Com a chave Pix cadastrada, o cliente paga e anexa o comprovante (foto ou PDF, até 8 MB) antes de mandar o pedido no WhatsApp.
- Os comprovantes só abrem pelo painel, com a senha. Ninguém de fora consegue ler pedidos nem comprovantes.
- Sempre confira no app do banco se o dinheiro entrou antes de enviar a mercadoria. Um comprovante pode ser falso.

## 5. Estoque

- Para controlar o estoque de um produto, vá em **Produtos › Editar**, marque **Controlar estoque deste produto** e preencha a quantidade de cada cor e tamanho. Depois toque em **Salvar no site**.
- O cliente não consegue colocar na sacola mais peças do que tem no estoque. Quando uma cor ou tamanho chega a 0, aparece como esgotado, e quando tudo zera o produto inteiro aparece como esgotado.
- Na aba **Pedidos**, ao marcar o pedido como **pago** (ou enviado ou entregue), as peças saem do estoque, e o pedido mostra "✓ Estoque baixado".
- Se o pedido for **cancelado** ou voltar para novo, as peças voltam para o estoque.
- Produtos sem a opção marcada continuam como antes, só com o "esgotado" manual.
- O estoque não fica reservado enquanto o pedido espera pagamento: ele só baixa quando você marca como pago.

## 6. Conferir depois de subir

1. Abra o site e veja se os produtos aparecem.
2. **Entre no `#painel` uma vez logo depois de ligar o Firebase.** No primeiro acesso, o site grava sozinho os 10 produtos de exemplo no banco, já com 5 peças de cada tamanho. Sem isso, a baixa de estoque não funciona para eles.
3. No painel, mude algum texto, toque em **Salvar no site** e recarregue a página em outro celular.
4. Faça um pedido de teste e veja a mensagem chegar no WhatsApp e o pedido aparecer na aba **Pedidos**.
5. Na aba **Pix**, gere o código de teste de R$ 1,00 e pague pelo app do banco.

## Limites do plano gratuito

O Firebase Spark **nunca cobra**. Se um dia passar do limite (50 mil leituras por dia), o site para de carregar os dados até o dia seguinte. Para uma loja do Brás isso é bastante folga.

O tráfego do Render é dividido entre todos os sites da conta.
