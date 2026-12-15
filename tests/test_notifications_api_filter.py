"""GET /api/notifications filters, counts and pages on the server."""

from __future__ import annotations

import unittest
from unittest import mock

from orchstudio.interface import notifications as n


def rows():
    base = {"pid": "p", "projectName": "P", "card": "1", "title": "t", "text": "x", "type": "", "since": "", "day": ""}
    return [
        {**base, "id": "a", "kind": "you"},
        {**base, "id": "b", "kind": "bad"},
        {**base, "id": "c", "kind": "ok"},
        {**base, "id": "d", "kind": "you"},
        {**base, "id": "e", "kind": "ok"},
    ]


class NotificationsApiFilterTest(unittest.TestCase):
    def view(self, query, read=()):
        studio = mock.Mock()
        with (
            mock.patch.object(n, "_collect_items", return_value=rows()),
            mock.patch.object(n, "_read_store", return_value=set(read)),
        ):
            return n.notifications_view(studio, query)

    def test_filters_and_counts_come_from_the_api(self):
        data = self.view({"filter": "needsYou"}, read={"a"})
        self.assertEqual([x["id"] for x in data["items"]], ["a", "d"])
        self.assertEqual(data["counts"], {"all": 5, "unread": 4, "needsYou": 2})
        self.assertEqual(data["total"], 2)
        unread = self.view({"filter": "unread"}, read={"a"})
        self.assertEqual([x["id"] for x in unread["items"]], ["b", "c", "d", "e"])
        self.assertTrue(unread["actionError"])
        self.assertEqual(unread["actionUnread"], 2)

    def test_cursor_pages(self):
        first = self.view({"limit": "2"})
        self.assertEqual([x["id"] for x in first["items"]], ["a", "b"])
        self.assertEqual(first["nextCursor"], "2")
        last = self.view({"limit": "2", "cursor": first["nextCursor"]})
        self.assertEqual([x["id"] for x in last["items"]], ["c", "d"])
        end = self.view({"limit": "2", "cursor": last["nextCursor"]})
        self.assertEqual([x["id"] for x in end["items"]], ["e"])
        self.assertIsNone(end["nextCursor"])

    def test_unknown_filter_is_rejected(self):
        with self.assertRaises(n.FlowError):
            self.view({"filter": "todas"})


if __name__ == "__main__":
    unittest.main()
