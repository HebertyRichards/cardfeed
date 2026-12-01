export const messages = {
  app: {
    name: "cardfeed",
    title: "cardfeed — Aprenda idiomas no ritmo do seu feed",
    description:
      "Repetição espaçada com cards em formato de feed, revisões em stories e exame de nível CEFR.",
  },
  health: {
    heading: "Status do serviço",
    subheading: "Verificação de prontidão da API (/health/ready)",
    statusLabel: "API",
    databaseLabel: "Banco de dados",
    redisLabel: "Redis",
    states: {
      ready: "Pronto",
      degraded: "Indisponível",
      unreachable: "Sem conexão",
    },
    checkStates: {
      ok: "Operacional",
      fail: "Falha",
      unknown: "Indisponível",
    },
    reasons: {
      missing_config: "API_URL não configurada no servidor.",
      timeout: "Tempo limite excedido ao consultar a API.",
      network: "Não foi possível alcançar a API.",
      invalid_response: "A API retornou uma resposta inesperada.",
    },
  },
} as const;
