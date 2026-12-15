"""GET /api/notifications groups and orders on the server and returns full group totals."""

from __future__ import annotations

import unittest
from unittest import mock

from orchstudio.interface import notifications as n


def rows():
    base = {"card": "1", "title": "t", "text": "x", "type": "", "since": "", "kind": "you"}
    return [
        {**base, "id": "a", "pid": "p1", "projectName": "One", "day": "Hoje"},
        {**base, "id": "b", "pid": "p2", "projectName": "Two", "day": "Ontem"},
        {**base, "id": "c", "pid": "p1", "projectName": "One", "day": "Hoje"},
        {**base, "id": "d", "pid": "p2", "projectName": "Two", "day": "Antes"},
        {**base, "id": "e", "pid": "p1", "projectName": "One", "day": "Ontem"},
    ]


class NotificationsApiGroupTest(unittest.TestCase):
    def view(self, query):
        studio = mock.Mock()
        with (
            mock.patch.object(n, "_collect_items", return_value=rows()),
            mock.patch.object(n, "_read_store", return_value=set()),
        ):
            return n.notifications_view(studio, query)

    def test_groups_by_project_with_totals_across_pages(self):
        data = self.view({"group": "project", "limit": "2"})
        self.assertEqual([x["id"] for x in data["items"]], ["a", "c"])
        self.assertEqual({x["groupKey"] for x in data["items"]}, {"p1"})
        self.assertEqual(
            data["groups"],
            [{"key": "p1", "label": "One", "total": 3}, {"key": "p2", "label": "Two", "total": 2}],
        )
        nxt = self.view({"group": "project", "limit": "2", "cursor": data["nextCursor"]})
        self.assertEqual([x["id"] for x in nxt["items"]], ["e", "b"])

    def test_groups_by_date_with_stable_keys(self):
        data = self.view({"group": "date"})
        self.assertEqual([x["id"] for x in data["items"]], ["a", "c", "b", "e", "d"])
        self.assertEqual([g["key"] for g in data["groups"]], ["today", "yesterday", "before"])
        self.assertEqual([g["total"] for g in data["groups"]], [2, 2, 1])

    def test_no_group_keeps_the_order(self):
        data = self.view({})
        self.assertEqual(data["group"], "none")
        self.assertEqual(data["groups"], [])
        self.assertEqual([x["id"] for x in data["items"]], ["a", "b", "c", "d", "e"])
        self.assertIsNone(data["items"][0]["groupKey"])

    def test_unknown_group_is_rejected(self):
        with self.assertRaises(n.FlowError):
            self.view({"group": "data"})


if __name__ == "__main__":
    unittest.main()
