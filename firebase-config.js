// ============================================================
// BOX DAS PERUANA · ligação com o Firebase
// Cole aqui o firebaseConfig do seu projeto (Firebase > Configurações
// do projeto > Seus apps > App da Web). Enquanto estiver com "COLE_AQUI",
// o site abre em MODO DEMONSTRAÇÃO: tudo fica só no navegador.
// ============================================================
export const FIREBASE = {
  apiKey: "AIzaSyBNKZD4DuplP59pBcP0xDNkeJxbeIA9Fwg",
  authDomain: "box-das-peruana.firebaseapp.com",
  projectId: "box-das-peruana",
  storageBucket: "box-das-peruana.firebasestorage.app",
  messagingSenderId: "551396426521",
  appId: "1:551396426521:web:9302c15f2b88c8eeac3b88"
};

// E-mail do usuário do painel, criado em Authentication > Users.
// A senha desse usuário é a senha da área do lojista.
// Se mudar este e-mail, mude também no firestore.rules (função painel()).
export const EMAIL_PAINEL = "painel@boxdasperuana.app";

// Senha da área do lojista no MODO DEMONSTRAÇÃO (sem Firebase).
export const SENHA_DEMO = "1234";
