export type SplashStepKey = "token" | "server" | "projects" | "profile" | "doctor";

export type SplashStep = {
  key: SplashStepKey;
  title: string;
  detail: string;
};

export const SPLASH_STEPS: SplashStep[] = [
  {
    key: "token",
    title: "Lendo a chave da sessão",
    detail: "TokenStore.take() lê o #token= do link e limpa a barra de endereço",
  },
  {
    key: "server",
    title: "Conectando ao orch serve",
    detail: "GET /api/session (traz a versão)",
  },
  {
    key: "projects",
    title: "Carregando projetos",
    detail: "GET /api/projects",
  },
  {
    key: "profile",
    title: "Lendo seu perfil",
    detail: "GET /api/profile",
  },
  {
    key: "doctor",
    title: "Verificando o doctor",
    detail: "GET /api/projects/:pid/health, quando a rota é de um projeto",
  },
];
