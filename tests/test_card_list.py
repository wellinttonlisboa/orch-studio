"""The cards list of a project: filters, search, sort, pagination and the counts of each filter, all server side."""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

from orchstudio.application.card_list import column_of, list_cards, parse_card_list_query, status_of
from orchstudio.application.errors import CodedError

ME = "me@example.com"


def card(
    cid,
    situation="ready",
    type="feature",
    owner=ME,
    title=None,
    phase="specify",
    gate=None,
    cost=0,
    updated="",
    *,
    created_by=None,
    summary_owner=None,
):
    created = created_by if created_by is not None else owner
    row = {
        "id": cid,
        "title": title or f"Card {cid}",
        "type": type,
        "situation": situation,
        "phase": phase,
        "gate": gate,
        "cost": cost,
        "updatedAt": updated,
        "facts": {"createdBy": created},
    }
    if summary_owner is not None:
        row["owner"] = summary_owner
    return row


GATE = {"name": "spec", "choice": "approve"}
BOARD = [
    card("1", "you", gate=GATE, owner=ME, updated="2026-12-01"),
    card("2", "blocked", "bug", owner="ana@example.com", updated="2026-12-03"),
    card("3", "agent", "hotfix", owner=ME, updated="2026-12-02", cost=3),
    card("4", "done", owner="ana@example.com", title="Extrato em PDF", updated="2026-12-04", cost=1),
    card("5", "ready", "bug", owner=ME, phase="homolog", updated="2026-12-05"),
    card("6", "ready", owner=ME),
]


def run(**params):
    return list_cards(BOARD, parse_card_list_query({k: str(v) for k, v in params.items()}, ME))


def ids(page):
    return [c["id"] for c in page["items"]]


class CardListTest(unittest.TestCase):
    def test_status_and_column_rules_match_the_board(self):
        self.assertEqual([status_of(c) for c in BOARD], ["you", "bad", "agent", "ok", "idle", "idle"])
        self.assertEqual([column_of(c, "state") for c in BOARD], ["you", "you", "agent", "done", "homolog", "waiting"])
        self.assertEqual(
            [column_of(c, "type") for c in BOARD], ["feature", "bug", "hotfix", "feature", "bug", "feature"]
        )

    def test_a_decision_without_a_gate_asks_nothing_but_stays_in_the_you_column(self):
        odd = card("7", "you", gate=None)
        self.assertEqual((status_of(odd), column_of(odd, "state")), ("idle", "you"))

    def test_no_filter_lists_everything_in_id_order_with_the_counts(self):
        page = run()
        self.assertEqual(ids(page), ["1", "2", "3", "4", "5", "6"])
        self.assertEqual((page["total"], page["page"], page["pageSize"]), (6, 1, 30))
        self.assertEqual(page["counts"]["status"], {"all": 6, "you": 1, "bad": 1, "agent": 1, "ok": 1, "idle": 2})
        self.assertEqual(page["counts"]["scope"], {"mine": 4, "all": 6})
        self.assertEqual(page["counts"]["columns"], {"agent": 1, "you": 2, "waiting": 1, "homolog": 1, "done": 1})
        self.assertEqual(page["counts"]["peers"], {"you": 0, "bad": 1})

    def test_several_values_of_one_filter_are_an_or(self):
        self.assertEqual(ids(run(status="you,bad")), ["1", "2"])
        self.assertEqual(ids(run(type="bug,hotfix")), ["2", "3", "5"])
        self.assertEqual(ids(run(owner="ANA@example.com")), ["2", "4"])

    def test_filters_combine_and_search_reads_the_id_and_the_title(self):
        self.assertEqual(ids(run(type="bug", status="idle")), ["5"])
        self.assertEqual(ids(run(q="extrato")), ["4"])
        self.assertEqual(ids(run(q="3")), ["3"])

    def test_scope_mine_keeps_the_cards_of_the_developer(self):
        self.assertEqual(ids(run(scope="mine")), ["1", "3", "5", "6"])
        page = list_cards(BOARD, parse_card_list_query({"scope": "mine"}, ""))
        self.assertEqual(page["items"], [])

    def test_scope_mine_uses_summary_owner_when_created_by_is_a_display_name(self):
        board = [
            card(
                "9",
                owner=ME,
                created_by="Wellintton Lisboa",
                summary_owner=ME,
                situation="ready",
            ),
            card("10", owner="ana@example.com", created_by="Ana Dev", summary_owner="ana@example.com"),
        ]
        page = list_cards(board, parse_card_list_query({}, ME))
        self.assertEqual(page["counts"]["scope"], {"mine": 1, "all": 2})
        self.assertEqual(ids(list_cards(board, parse_card_list_query({"scope": "mine"}, ME))), ["9"])

    def test_the_count_of_a_filter_ignores_that_filter_only(self):
        page = run(status="bad", scope="mine", type="bug")
        self.assertEqual(ids(page), [])
        self.assertEqual(page["counts"]["status"], {"all": 1, "you": 0, "bad": 0, "agent": 0, "ok": 0, "idle": 1})
        self.assertEqual(page["counts"]["scope"], {"mine": 1, "all": 2})
        self.assertEqual(sum(page["counts"]["columns"].values()), 0)

    def test_columns_follow_the_grouping_and_the_column_filter_pages_one_column(self):
        by_type = run(group="type")
        self.assertEqual(by_type["counts"]["columns"], {"feature": 3, "bug": 2, "hotfix": 1})
        one = run(column="you")
        self.assertEqual(ids(one), ["1", "2"])
        self.assertEqual(one["total"], 2)
        self.assertEqual(one["counts"]["columns"]["you"], 2)

    def test_sort_and_pagination(self):
        self.assertEqual(ids(run(sort="updated", order="desc"))[:3], ["5", "4", "2"])
        self.assertEqual(ids(run(sort="cost", order="desc"))[:2], ["3", "4"])
        self.assertEqual(ids(run(sort="title"))[0], "1")
        second = run(pageSize=4, page=2)
        self.assertEqual((ids(second), second["total"], second["page"], second["pageSize"]), (["5", "6"], 6, 2, 4))
        self.assertEqual(ids(run(page=9)), [])

    def test_a_bad_parameter_is_a_coded_error(self):
        for params in ({"status": "nope"}, {"scope": "x"}, {"page": "0"}, {"pageSize": "500"}, {"group": "x"}):
            with self.assertRaises(CodedError) as ctx:
                parse_card_list_query(params)
            self.assertEqual(ctx.exception.code, "api.error.invalid_param")
        with self.assertRaises(CodedError):
            parse_card_list_query({"group": "type", "column": "you"})

    def test_a_card_that_failed_to_load_has_no_facts_and_still_counts(self):
        broken = {"id": "9", "title": "9", "error": "x", "situation": "blocked", "phase": "specify"}
        page = list_cards([broken], parse_card_list_query({}, ME))
        self.assertEqual(ids(page), ["9"])
        self.assertEqual(page["counts"]["status"]["bad"], 1)


if __name__ == "__main__":
    unittest.main()
