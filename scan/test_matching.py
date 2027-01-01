"""Offline-Tests der Rolleninterpretation und kostenlosen Ergebnis-Auswahl (ohne API-Kosten)."""
import unittest
from datetime import date, timedelta
from unittest.mock import patch

import saas
from sources import Job


SPORT = {"roles": ["Sportwissenschaftler", "Sportanalyst", "Therapeut"],
         "role_variants": ["Physiotherapeut", "Ergotherapeut", "Therapeut", "Sporttherapeut", "Trainingswissenschaftler"],
         "search_terms": ["Sportwissenschaft", "Therapeut", "Logopädie"]}


class MatchingTests(unittest.TestCase):
    def test_sports_context(self):
        for title in ("Sportwissenschaftler (m/w/d)", "Sportanalyst im Nachwuchsleistungssport",
                      "Sporttherapeut (Berufseinstieg)", "Bewegungstherapeut", "Assistenz Leistungsdiagnostik",
                      "Sport- und Gymnastiklehrer/in"):
            with self.subTest(title=title):
                self.assertFalse(saas.title_blocked(title, SPORT))
                self.assertGreater(saas.title_score(title, SPORT), 0)
        for title in ("Ergotherapeut:in (m/w/d)", "Physiotherapeut für Intensivpflege", "Logopäden/Sprachtherapeuten",
                      "Psychotherapeut", "Occupational Therapist"):
            with self.subTest(title=title):
                self.assertTrue(saas.title_blocked(title, SPORT))
                self.assertEqual(saas.title_score(title, SPORT), 0)
        self.assertNotIn("Therapeut", saas.role_context(SPORT["roles"]))
        self.assertNotIn("Physiotherapeut", saas.role_variants(SPORT))
        self.assertNotIn("Therapeut", saas.role_variants(SPORT, "search_terms"))
        self.assertNotIn("%Therapeut%", saas.search_patterns(SPORT))
        self.assertNotIn("%Physiotherapeut%", saas.search_patterns(SPORT))

    def test_sports_single_role_and_alternatives(self):
        profile = {"roles": ["Sportwissenschaft"]}
        self.assertTrue(saas.title_blocked("Ergotherapeut", profile))
        self.assertGreater(saas.title_score("Sporttherapeut", profile), 0)
        self.assertFalse(saas.title_blocked("Physiotherapeut oder Sporttherapeut", profile))
        self.assertFalse(saas.title_blocked("Physiotherapeut", {"roles": ["Sportwissenschaftler", "Physiotherapeut"]}))

    def test_other_professions_unchanged(self):
        cases = [("Entwicklungsingenieur", "Entwicklungsingenieur Luftfahrt"), ("Ergotherapeut", "Ergotherapeut Pädiatrie"),
                 ("Physiotherapeut", "Physiotherapeut Intensivpflege"), ("Key Account Manager", "Key Account Manager Automotive"),
                 ("Assistenzarzt Arbeitsmedizin", "Assistenzarzt für Arbeitsmedizin")]
        for role, title in cases:
            with self.subTest(role=role):
                self.assertGreater(saas.title_score(title, {"roles": [role]}), 0)
        self.assertFalse(saas.title_blocked("Ergotherapeut", {"roles": ["Therapeut"]}))
        self.assertEqual(saas.title_score("Ergotherapeut", {"roles": ["Therapeut"]}), 0)
        self.assertTrue(saas.title_blocked("Senior Entwicklungsingenieur", {"roles": ["Entwicklungsingenieur"],
                                                                           "experience_levels": ["0-3"]}))

    def test_ranking(self):
        old = Job("Original", "Sportwissenschaftler", "https://example.com/old", posted=date.today()-timedelta(days=90), source="HTML")
        fresh = Job("Agentur", "Fitness-Trainer", "https://example.com/new", posted=date.today(), source="Arbeitsagentur")
        self.assertEqual(saas.rank_hits([(fresh, 0, ""), (old, 3, "")])[0][0], old)


class FakeDB:
    def __init__(self, rows):
        self.rows = {r["posting_url"]: dict(r) for r in rows}

    def get(self, table, query):
        assert table == "user_postings"
        return list(self.rows.values())

    def patch(self, table, query, values):
        from urllib.parse import unquote
        q = unquote(query)
        for url, row in self.rows.items():
            if f'"{url}"' in q and row["status"] in ("neu", "gesehen") and row["origin"] == "startscan":
                row.update(values)

    def upsert(self, table, rows, conflict):
        for row in rows:
            self.rows[row["posting_url"]].update(row)


class PaywallTests(unittest.TestCase):
    def make_feed(self, n=12, free=True):
        hits = [(Job(f"Firma {i}", f"Stelle {i}", f"https://example.com/{i}"), i, "") for i in range(n)]
        rows = [{"posting_url": j.url, "status": "neu", "origin": "startscan", "locked": i >= saas.FREE_JOBS}
                for i, (j, _sc, _n) in enumerate(hits)]
        d = FakeDB(rows)
        feed = saas.HitFeed(d, "test", {}, free)
        feed.hits = hits
        feed.locked = {r["posting_url"]: r["locked"] for r in rows}
        return feed, d

    @patch.object(saas, "DRY", False)
    def test_top_ten_across_sources(self):
        feed, d = self.make_feed()
        result = feed.finish()
        self.assertEqual(sum(not r["locked"] for r in d.rows.values()), 10)
        self.assertTrue(d.rows["https://example.com/0"]["locked"])
        self.assertFalse(d.rows["https://example.com/11"]["locked"])
        self.assertEqual([h[1] for h in result], list(reversed(range(12))))

    @patch.object(saas, "DRY", False)
    def test_less_than_ten_and_paid(self):
        for n, free in ((6, True), (12, False)):
            feed, d = self.make_feed(n, free)
            feed.finish()
            self.assertTrue(all(not r["locked"] for r in d.rows.values()))

    @patch.object(saas, "DRY", False)
    def test_user_choices_survive(self):
        feed, d = self.make_feed()
        d.rows["https://example.com/0"]["status"] = "gemerkt"
        d.rows["https://example.com/1"]["status"] = "ausgeblendet"
        result = feed.finish()
        self.assertFalse(d.rows["https://example.com/0"]["locked"])
        self.assertEqual(d.rows["https://example.com/1"]["status"], "ausgeblendet")
        self.assertNotIn("https://example.com/1", [h[0].url for h in result])
        self.assertEqual(len([r for r in d.rows.values() if not r["locked"] and r["status"] != "ausgeblendet"]), 10)

    @patch.object(saas, "DRY", True)
    def test_bad_location_duplicate_does_not_replace_valid_posting(self):
        old = Job("Firma", "Sporttherapeut", "https://example.com/ba", source="Arbeitsagentur")
        new = Job("Firma", "Sporttherapeut", "https://example.com/karriere", source="HTML")
        feed = saas.HitFeed(None, "test", SPORT, True)
        feed.hits = [(old, 3, "")]
        feed.locked = {old.url: False}
        with patch.object(saas, "store_postings"), patch.object(saas, "judge", return_value=[(new, 3, "")]), \
             patch.object(saas, "locate", return_value={}), patch.object(saas, "drop_far", return_value=[]):
            feed.add([], [(new, 3, "")])
        self.assertEqual(feed.hits[0][0], old)


if __name__ == "__main__":
    unittest.main()
