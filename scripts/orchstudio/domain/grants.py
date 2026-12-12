"""Decisions a developer makes in the Claude Code chat, turned into one-time grants the engine checks.

Agents never approve, answer, accept findings, choose a verdict, deploy or validate. In a Claude Code session the developer
does all of that without leaving the chat, and each decision comes from something only the developer produces:

- what the developer typed (the UserPromptSubmit hook sees the prompt), such as /orch-approve <card>;
- the option the developer chose in a question (the PostToolUse hook of AskUserQuestion sees the answer).

The hooks record grants; the engine spends them. Questions the hooks understand (the skills ask exactly these):

    Aprovar <card> (...)?             option "Aprovar"                  -> approve what is waiting
    Quais aprovar em <card>?          several options, each a target    -> approve the chosen targets
    Deploy de <card>?                 "Publicado em homologação" | "Publicado em produção"
                                                                         -> orch deploy <card> --env homolog|production
    Validação de <card>?              several options, each CRITERION-n or Regressão
                                                                         -> orch validate <card> <items>
    Veredito de <card>?               Aprovado | Aprovado com ressalva | Reprovado
                                                                         -> orch verdict <value> and approve signoff
    Casos falhando em <card>?         option starting with "Seguir"     -> approve the test-report
    Aceitar quais achados de <card>?  several options, each a FINDING-n -> orch accept <card> <ids>
    Commitar <card> (...)?            option "Commitar"                 -> orch commit <card>
    Achado FINDING-n de <card>?       Corrigir no build | Aceitar | Deixar aberto
                                                                         -> "Aceitar": orch accept <card> FINDING-n

Every answer and every typed prompt is also kept for a while as something the developer said, so `orch answer --text`
only records text the developer actually chose or typed. Outside Claude Code (own terminal) nothing of this applies;
under the orchestrator (ORCH_AGENT) all of it is refused.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

GRANT_MINUTES = 10
SAID_MINUTES = 60
APPROVE, DEPLOY, VALIDATE, VERDICT, ACCEPT, COMMIT = "approve", "deploy", "validate", "verdict", "accept", "commit"
DEPLOY_OPTIONS = {"publicado em homologação": "homolog", "publicado em homologacao": "homolog",
                  "publicado em produção": "production", "publicado em producao": "production"}

VERDICT_OPTIONS = {"aprovado": "approved", "aprovado com ressalva": "approved_with_reservations",
                   "reprovado": "rejected"}

_CARD = r"(?P<card>[A-Za-z0-9][A-Za-z0-9_-]*)"
_TYPED = re.compile(r"^\s*/orch-approve(?:\s+" + _CARD + r")?(?P<targets>(?:\s+[^\s-][^\s]*)*)\s*$", re.IGNORECASE)
_QUESTIONS = {
    "approve": re.compile(r"^\s*Aprovar\s+" + _CARD + r"\b", re.IGNORECASE),
    "commit": re.compile(r"^\s*Commitar\s+" + _CARD + r"\b", re.IGNORECASE),
    "approve_some": re.compile(r"^\s*Quais\s+aprovar\s+em\s+" + _CARD + r"\b", re.IGNORECASE),
    "deploy": re.compile(r"^\s*Deploy\s+de\s+" + _CARD + r"\b", re.IGNORECASE),
    "validate": re.compile(r"^\s*Valida[çc][ãa]o\s+de\s+" + _CARD + r"\b", re.IGNORECASE),
    "verdict": re.compile(r"^\s*Veredito\s+de\s+" + _CARD + r"\b", re.IGNORECASE),
    "failing": re.compile(r"^\s*Casos\s+falhando\s+em\s+" + _CARD + r"\b", re.IGNORECASE),
    "accept": re.compile(r"^\s*Aceitar\s+quais\s+achados\s+de\s+" + _CARD + r"\b", re.IGNORECASE),
    "finding": re.compile(r"^\s*Achado\s+(?P<finding>FINDING-\d+)\s+de\s+" + _CARD + r"\b", re.IGNORECASE),
}
_FINDING = re.compile(r"\bFINDING-\d+\b", re.IGNORECASE)


@dataclass(frozen=True)
class Grant:
    card: str
    action: str                          # approve, deploy, validate, verdict, accept
    by: str                              # how the developer decided: typed /orch-approve, chose "Aprovar"...
    targets: tuple[str, ...] | None = None   # approve: artifacts (None = whatever is waiting); accept: FINDING ids
    value: str | None = None             # verdict: approved, approved_with_reservations, rejected


def normalize(text: str) -> str:
    return " ".join(str(text or "").split()).casefold()


def _choices(answer) -> list[str]:
    """One option, or several when the question allowed more than one (the tool joins them with commas)."""
    if isinstance(answer, (list, tuple)):
        return [str(a).strip() for a in answer if str(a).strip()]
    return [a.strip() for a in str(answer or "").split(",") if a.strip()]


def from_prompt(prompt: str, branch_card: str | None = None) -> list[Grant]:
    """Grants a typed prompt gives: /orch-approve [card] [target...]."""
    match = _TYPED.match(prompt or "")
    if not match:
        return []
    card = match["card"] or branch_card
    targets = tuple(match["targets"].split()) or None
    return [Grant(card.upper(), APPROVE, "typed /orch-approve", targets)] if card else []


def answers_of(tool_input: dict, tool_response=None) -> dict[str, object]:
    answers = dict(tool_input.get("answers") or {})
    if isinstance(tool_response, dict):
        answers.update(tool_response.get("answers") or {})
    return answers


def from_choice(tool_input: dict, tool_response=None) -> list[Grant]:
    """Grants given by the developer's answers to AskUserQuestion."""
    answers = answers_of(tool_input, tool_response)
    grants: list[Grant] = []
    for question in tool_input.get("questions") or []:
        text = question.get("question", "")
        chosen = _choices(answers.get(text, ""))
        if not chosen:
            continue
        first = re.sub(r"\s*\((sugerid[oa]|recomendad[oa]|recommended|suggested)\)\s*$", "", normalize(chosen[0]))
        for kind, pattern in _QUESTIONS.items():
            match = pattern.match(text)
            if not match:
                continue
            card = match["card"].upper()
            if kind == "approve" and first == "aprovar":
                grants.append(Grant(card, APPROVE, 'chose "Aprovar"'))
            elif kind == "commit" and first == "commitar":
                grants.append(Grant(card, COMMIT, 'chose "Commitar"'))
            elif kind == "approve_some":
                picked = tuple(c.split()[0] for c in chosen if c.split())
                if picked:
                    grants.append(Grant(card, APPROVE, "chose what to approve", picked))
            elif kind == "deploy" and first in DEPLOY_OPTIONS:
                grants.append(Grant(card, DEPLOY, f'chose "{chosen[0]}"', value=DEPLOY_OPTIONS[first]))
            elif kind == "validate":
                items = tuple(validation_item(c) for c in chosen if validation_item(c))
                if items:
                    grants.append(Grant(card, VALIDATE, "chose what is validated", items))
            elif kind == "verdict" and first in VERDICT_OPTIONS:
                grants.append(Grant(card, VERDICT, f'chose "{chosen[0]}"', value=VERDICT_OPTIONS[first]))
                grants.append(Grant(card, APPROVE, f'chose "{chosen[0]}"', ("signoff",)))
            elif kind == "failing" and first.startswith("seguir"):
                grants.append(Grant(card, APPROVE, "chose to go on with failing cases", ("test-report",)))
            elif kind == "finding" and first.startswith("aceitar"):
                grants.append(Grant(card, ACCEPT, "chose to accept the finding", (match["finding"].upper(),)))
            elif kind == "accept":
                ids = tuple(sorted({f.upper() for c in chosen for f in _FINDING.findall(c)}))
                if ids:
                    grants.append(Grant(card, ACCEPT, "chose the findings to accept", ids))
            break
    return grants


def validation_item(text: str) -> str | None:
    """CRITERION-n or REGRESSION from an option label such as "CRITERION-2 período vazio" or "Regressão"."""
    words = str(text or "").split()
    if not words:
        return None
    first = words[0].strip(".:,").upper()
    if first.startswith("CRITERION-"):
        return first
    return "REGRESSION" if normalize(words[0]).startswith(("regress", "regressão")) else None


def said_in_choice(tool_input: dict, tool_response=None) -> list[str]:
    """Everything the developer chose or typed in the answers, kept as something they said."""
    out = []
    for answer in answers_of(tool_input, tool_response).values():
        out += _choices(answer) if isinstance(answer, (list, tuple)) else [str(answer)]
    return [a for a in out if a.strip()]


def matches(grant: dict, action: str, targets: list[str] | None = None, value: str | None = None) -> bool:
    """Whether a stored grant allows the action.

    approve: a grant without targets allows whatever is waiting; one with targets allows those (and an approve
    without a target, which then approves exactly them). accept: every requested FINDING must be in the grant.
    verdict and deploy: the value (verdict, environment) must be the one chosen. validate: like accept."""
    if grant.get("action") != action:
        return False
    if action == VERDICT:
        return grant.get("value") == value
    if action == DEPLOY:
        return grant.get("value") == value
    allowed = grant.get("targets")
    wanted = [t.upper() for t in targets or []]
    if action in (ACCEPT, VALIDATE):
        return bool(wanted) and allowed is not None and set(wanted) <= {a.upper() for a in allowed}
    return allowed is None or not wanted or set(wanted) <= {a.upper() for a in allowed}
