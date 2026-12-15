/** Stable API error codes → user-visible copy (pt-BR, en, es). */
export const apiErrorEn: Record<string, string> = {
  "project.context.required": "Analyze the project first: without context, cards and sessions cannot start",
  "project.not_prepared": "Prepare this project for orch first",
  "project.update_files_failed": "Could not update Orch Studio files in this project",
  "project.reveal_failed": "Could not reveal the folder in the file manager",
  "project.health.blocked": "Resolve pending Doctor items before continuing",
  "update.check.unknown_install": "Unknown install: run ./install.sh once so the studio knows where updates come from",
  "update.check.checkout_gone": "The Orch Studio folder is missing at {path}",
  "update.check.index_empty": "The package registry lists no orch-studio version",
  "update.check.failed": "Could not check for updates",
  "api.error.generic": "Something went wrong",
  "api.error.internal": "An internal error occurred",
  "api.error.not_found": "Not found",
  "api.error.invalid_param": "That filter is not valid: {param}",
};

export const apiErrorPt: Record<string, string> = {
  "project.context.required": "Analise o projeto antes: sem o contexto, cards e sessões não começam",
  "project.not_prepared": "Prepare o projeto para o orch antes",
  "project.update_files_failed": "Não deu para atualizar os arquivos do Orch Studio neste projeto",
  "project.reveal_failed": "Não deu para mostrar a pasta no gerenciador de arquivos",
  "project.health.blocked": "Resolva as pendências do Doctor antes de continuar",
  "update.check.unknown_install":
    "Instalação desconhecida: rode ./install.sh uma vez para o studio saber de onde vêm as atualizações",
  "update.check.checkout_gone": "A pasta do Orch Studio não está mais em {path}",
  "update.check.index_empty": "O registro não lista nenhuma versão do orch-studio",
  "update.check.failed": "Não deu para verificar atualizações",
  "api.error.generic": "Algo deu errado",
  "api.error.internal": "Erro interno",
  "api.error.not_found": "Não encontrado",
  "api.error.invalid_param": "Esse filtro não é válido: {param}",
};

export const apiErrorEs: Record<string, string> = {
  "project.context.required": "Analiza el proyecto antes: sin contexto, cards y sesiones no empiezan",
  "project.not_prepared": "Prepara el proyecto para orch primero",
  "project.update_files_failed": "No se pudieron actualizar los archivos de Orch Studio en este proyecto",
  "project.reveal_failed": "No se pudo mostrar la carpeta en el administrador de archivos",
  "project.health.blocked": "Resuelve las pendencias del Doctor antes de continuar",
  "update.check.unknown_install":
    "Instalación desconocida: ejecuta ./install.sh una vez para que el studio sepa de dónde vienen las actualizaciones",
  "update.check.checkout_gone": "Falta la carpeta de Orch Studio en {path}",
  "update.check.index_empty": "El registro no lista ninguna versión de orch-studio",
  "update.check.failed": "No se pudo comprobar actualizaciones",
  "api.error.generic": "Algo salió mal",
  "api.error.internal": "Error interno",
  "api.error.not_found": "No encontrado",
  "api.error.invalid_param": "Ese filtro no es válido: {param}",
};
