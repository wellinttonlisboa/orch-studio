"""orchstudio: deterministic engine of the skill-driven development flow.

Layers (dependencies point inward):
    interface      -> CLI, presenters, composition root
    application    -> use cases and ports (interfaces to the outside world)
    infrastructure -> adapters: filesystem, markdown, git, sqlite, http, Orch Studio files
    domain         -> pure model: tasks, flows, trace ids, lint rules, policies
"""

VERSION = "2.16.26"

