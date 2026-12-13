"""Reconstrói a projeção de leitura do Orch Studio a partir dos arquivos do repositório."""

from __future__ import annotations


def _projection_kwargs(c):
    from ...infrastructure.developers import JsonTeamFile
    from ...infrastructure.global_sprints import GlobalSprintStore

    return dict(
        queries=c.studio_queries(),
        events=c.events,
        journal=c.journal,
        team=JsonTeamFile(c.config.orch_dir).load(),
        sprint_store=c.sprints(),
        global_sprints=GlobalSprintStore(c.local_db, c.config.orch_dir),
        repo_root=c.config.root,
        clock=c.clock,
    )


class SyncStudioProjection:
    def __init__(self, container):
        self._c = container

    def execute(self) -> int:
        store = self._c.studio_projection
        return store.sync(**_projection_kwargs(self._c))


class RebuildStudioProjection:
    def __init__(self, container):
        self._c = container

    def execute(self) -> int:
        store = self._c.studio_projection
        return store.rebuild(**_projection_kwargs(self._c))
