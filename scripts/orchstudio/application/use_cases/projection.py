"""Reconstrói a projeção de leitura do Orch Studio a partir dos arquivos do repositório."""

from __future__ import annotations


class RebuildStudioProjection:
    def __init__(self, container):
        self._c = container

    def execute(self) -> int:
        from ...infrastructure.developers import JsonTeamFile
        from ...infrastructure.global_sprints import GlobalSprintStore

        queries = self._c.studio()
        store = self._c.studio_projection
        team = JsonTeamFile(self._c.config.orch_dir).load()
        global_sprints = GlobalSprintStore(self._c.local_db, self._c.config.orch_dir)
        return store.rebuild(
            queries,
            events=self._c.events,
            journal=self._c.journal,
            team=team,
            sprint_store=self._c.sprints(),
            global_sprints=global_sprints,
            repo_root=self._c.config.root,
            clock=self._c.clock,
        )
