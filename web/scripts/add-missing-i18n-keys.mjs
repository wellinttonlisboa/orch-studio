import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(import.meta.dirname, "..");
const i18nDir = path.join(ROOT, "src/ui/i18n");

const { catalogEn: en0 } = await import(pathToFileURL(path.join(i18nDir, "catalog-en.ts")).href);
const { catalogPt: pt0 } = await import(pathToFileURL(path.join(i18nDir, "catalog-pt.ts")).href);
const { catalogEs: es0 } = await import(pathToFileURL(path.join(i18nDir, "catalog-es.ts")).href);

/** @type {Record<string, { en: string; pt: string; es: string }>} */
const ADD = {
  "ui.home.legend.you.title": {
    en: "Waiting for you",
    pt: "Espera você",
    es: "Te espera",
  },
  "ui.home.legend.neutral.title": {
    en: "Idle or inactive",
    pt: "Parado ou sem atividade",
    es: "Parado o sin actividad",
  },
  "ui.onboard.open.repo.detail": {
    en: "Choose the project's git folder. Nothing is copied — orch works on those files.",
    pt: "Escolha a pasta git do projeto. Nada é copiado — o orch trabalha nos arquivos dela.",
    es: "Elige la carpeta git del proyecto. No se copia nada: orch trabaja en sus archivos.",
  },
  "ui.search.or.filter.projects": {
    en: "Search or filter projects",
    pt: "Buscar ou filtrar projetos",
    es: "Buscar o filtrar proyectos",
  },
  "ui.settings.open": {
    en: "Settings open",
    pt: "Configurações abertas",
    es: "Configuración abierta",
  },
  "ui.size.medium": {
    en: "Medium",
    pt: "Médio",
    es: "Mediano",
  },
  "ui.default": {
    en: "Default",
    pt: "Padrão",
    es: "Predeterminado",
  },
  "ui.fast": {
    en: "fast",
    pt: "rápido",
    es: "rápido",
  },
  "ui.code.label": {
    en: "code",
    pt: "código",
    es: "código",
  },
  "ui.reasoning": {
    en: "reasoning",
    pt: "raciocínio",
    es: "razonamiento",
  },
  "ui.export.report.csv": {
    en: "Export report as CSV",
    pt: "Exportar relatório em CSV",
    es: "Exportar informe en CSV",
  },
  "ui.csv.export": {
    en: "CSV export",
    pt: "Exportação CSV",
    es: "Exportación CSV",
  },
  "ui.read.9.days.ago": {
    en: "read 9 days ago",
    pt: "lido há 9 dias",
    es: "leído hace 9 días",
  },
  "ui.demo.agents.md.no.architecture": {
    en: "AGENTS.md missing architecture and conventions",
    pt: "AGENTS.md sem arquitetura e convenções",
    es: "AGENTS.md sin arquitectura ni convenciones",
  },
  "ui.demo.analyze.project.first": {
    en: "Analyze the project first: without context, cards and sessions cannot start.",
    pt: "Analise o projeto antes: sem o contexto, cards e sessões não começam.",
    es: "Analiza el proyecto antes: sin contexto, los cards y sesiones no pueden empezar.",
  },
  "ui.demo.create.error": {
    en: "Create error (click Create and start)",
    pt: "Erro ao criar (clique Criar e começar)",
    es: "Error al crear (pulsa Crear y empezar)",
  },
  "ui.demo.pix.ios.qr": {
    en: "Pix QR does not open on iOS",
    pt: "QR do Pix não abre no iOS",
    es: "El QR de Pix no abre en iOS",
  },
  "ui.demo.validate.2.of.5.staging": {
    en: "Validate 2 of 5 criteria in staging",
    pt: "Validar 2 de 5 critérios em homologação",
    es: "Validar 2 de 5 criterios en homologación",
  },
  "ui.demo.answer.2.refine.questions": {
    en: "Answer 2 refinement questions",
    pt: "Responder 2 dúvidas do refinamento",
    es: "Responder 2 dudas del refinamiento",
  },
  "ui.demo.answer.questions": {
    en: "Answer questions",
    pt: "Responder dúvidas",
    es: "Responder dudas",
  },
  "ui.demo.calculation.history": {
    en: "Calculation history",
    pt: "Histórico de cálculos",
    es: "Historial de cálculos",
  },
  "ui.demo.memory.hotfix": {
    en: "Memory hotfix",
    pt: "Hotfix memória",
    es: "Hotfix memoria",
  },
  "ui.demo.peer.only": {
    en: "Peer only",
    pt: "Só do colega",
    es: "Solo del compañero",
  },
  "ui.demo.two.questions": {
    en: "2 questions",
    pt: "2 dúvidas",
    es: "2 dudas",
  },
  "ui.demo.cards.and.headers": {
    en: "cards and headers",
    pt: "cartões e cabeçalhos",
    es: "tarjetas y encabezados",
  },
  "ui.demo.searchable.multi.select": {
    en: "searchable list with multi-select",
    pt: "lista pesquisável com seleção múltipla",
    es: "lista buscable con selección múltiple",
  },
  "ui.demo.utilities": {
    en: "utilities",
    pt: "utilitários",
    es: "utilidades",
  },
  "ui.demo.validate.staging.short": {
    en: "validate staging",
    pt: "validar homologação",
    es: "validar homologación",
  },
  "ui.git.merge.blocks.save": {
    en: "Could not save to git: the repository has a merge in progress.",
    pt: "Não deu para salvar no git: o repositório tem um merge em andamento.",
    es: "No se pudo guardar en git: el repositorio tiene un merge en curso.",
  },
  "ui.splash.connection.refused.detail": {
    en: "GET /api/session → net::ERR_CONNECTION_REFUSED\nattempts: 3 · last at 15:36 (UTC-3)\n\nIn the project terminal, run:\n  orch serve\nand open the link it shows.",
    pt: "GET /api/session → net::ERR_CONNECTION_REFUSED\ntentativas: 3 · última às 15:36 (UTC-3)\n\nNo terminal do projeto, rode:\n  orch serve\ne abra o link que ele mostrar.",
    es: "GET /api/session → net::ERR_CONNECTION_REFUSED\nintentos: 3 · última a las 15:36 (UTC-3)\n\nEn la terminal del proyecto, ejecuta:\n  orch serve\ny abre el enlace que muestra.",
  },
  "ui.one.decision.waits.you": {
    en: "1 decision is waiting for you.",
    pt: "1 decisão espera você.",
    es: "1 decisión te espera.",
  },
  "ui.decision.waits": {
    en: "decision waiting",
    pt: "decisão espera",
    es: "decisión espera",
  },
  "ui.decisions.wait": {
    en: "decisions waiting",
    pt: "decisões esperam",
    es: "decisiones esperan",
  },
};

const catalogEn = { ...en0 };
const catalogPt = { ...pt0 };
const catalogEs = { ...es0 };

for (const [key, row] of Object.entries(ADD)) {
  if (!(key in catalogEn)) {
    catalogEn[key] = row.en;
    catalogPt[key] = row.pt;
    catalogEs[key] = row.es;
  }
}

function formatCatalog(name, obj) {
  const lines = Object.entries(obj)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
  return `/** Auto-generated UI message catalog (${name}). */\nexport const ${name} = {\n${lines.join("\n")}\n} as const;\n`;
}

fs.writeFileSync(path.join(i18nDir, "catalog-en.ts"), formatCatalog("catalogEn", catalogEn));
fs.writeFileSync(path.join(i18nDir, "catalog-pt.ts"), formatCatalog("catalogPt", catalogPt));
fs.writeFileSync(path.join(i18nDir, "catalog-es.ts"), formatCatalog("catalogEs", catalogEs));
console.log("added", Object.keys(ADD).length);
