"""Offline-Tests: Kein echter Exa-Aufruf und keine API-Kosten."""
import os
import unittest
from unittest.mock import Mock, patch

import exa_search as exa
import saas


PROFILE = {"roles": ["Sportwissenschaft", "Therapeut"], "role_variants": ["Sporttherapeut", "Leistungsdiagnostik"],
           "radius_km": 25, "full_name": "Test Name", "email": "test@example.org", "user_id": "pilot"}
SITES = [{"name": "München", "center": (48.14, 11.58)}]


class ExaTests(unittest.TestCase):
    def test_pilot_only_by_default(self):
        with patch.dict(os.environ, {"EXA_API_KEY": "fake", "SCAN_EXA_TEST_USER_ID": "pilot", "SCAN_EXA_PUBLIC": "false"}, clear=True):
            self.assertTrue(exa.enabled_for("pilot"))
            self.assertFalse(exa.enabled_for("someone-else"))
        with patch.dict(os.environ, {"EXA_API_KEY": "fake"}, clear=True):
            self.assertFalse(exa.enabled_for("pilot"))
            self.assertFalse(exa.enabled_for(""))

    def test_queries_bounded_and_no_account_data(self):
        for locations in (["80331 München"], ["München", "Augsburg", "Freising", "Ulm"]):
            q = exa.queries(PROFILE, locations)
            self.assertEqual(len(q), 3)
            text = " ".join(q)
            self.assertIn("Sportwissenschaft", text)
            self.assertIn("München", text)
            for value in ("Test Name", "test@example.org", "pilot", "80331"):
                self.assertNotIn(value, text)

    def test_results_skip_aggregators_and_untrusted_urls(self):
        for url in ("https://de.indeed.com/job/1", "https://evil.local/job/1", "http://127.0.0.1/", "https://user@site.de/job"):
            self.assertIsNone(exa.result_url(url))
        self.assertEqual(exa.result_url("https://jobs.firma.de/jobs/1#apply"), "https://jobs.firma.de/jobs/1")

    @patch.dict(os.environ, {"EXA_API_KEY": "fake", "SCAN_EXA_TEST_USER_ID": "pilot", "SCAN_EXA_PUBLIC": "false"})
    @patch.object(exa.requests, "post")
    def test_exhausted_or_missing_budget_never_calls_exa(self, post):
        db = Mock()
        db.rpc.return_value = False
        self.assertEqual(exa.search(db, "pilot", PROFILE, ["München"]), [])
        db.rpc.side_effect = RuntimeError("no budget function")
        self.assertEqual(exa.search(db, "pilot", PROFILE, ["München"]), [])
        post.assert_not_called()

    @patch.dict(os.environ, {"EXA_API_KEY": "fake", "SCAN_EXA_TEST_USER_ID": "pilot", "SCAN_EXA_PUBLIC": "false"})
    @patch.object(exa.requests, "post")
    def test_lite_requests_reserve_and_deduplicate(self, post):
        db = Mock()
        db.rpc.side_effect = [True, True, False]
        post.return_value.status_code = 200
        post.return_value.json.return_value = {"results": [
            {"url": "https://sport.example.org/jobs/1", "title": "Sporttherapeut", "highlights": ["München"]},
            {"url": "https://de.indeed.com/job/1", "title": "Aggregator"}]}
        result = exa.search(db, "pilot", PROFILE, ["München"])
        self.assertEqual(len(result), 1)
        self.assertEqual(post.call_count, 2)
        self.assertEqual(db.rpc.call_count, 3)
        for call in post.call_args_list:
            self.assertEqual(call.kwargs["json"]["type"], "lite")
            self.assertEqual(call.kwargs["json"]["numResults"], 10)
            self.assertFalse(call.kwargs["allow_redirects"])

    @patch.dict(os.environ, {"EXA_API_KEY": "fake", "SCAN_EXA_TEST_USER_ID": "pilot", "SCAN_EXA_PUBLIC": "false"})
    @patch.object(exa.requests, "post")
    def test_402_or_429_never_retries(self, post):
        db = Mock()
        db.rpc.return_value = True
        for status in (402, 429):
            post.reset_mock()
            post.return_value.status_code = status
            self.assertEqual(exa.search(db, "pilot", PROFILE, ["München"]), [])
            post.assert_called_once()

    @patch.object(saas, "DRY", False)
    @patch.object(saas.D, "public_url", return_value=True)
    @patch.object(saas.D, "geocode_cached", side_effect=[(48.14, 11.58), (48.14, 11.58), (52.52, 13.40)])
    @patch.object(saas.ai, "enabled", return_value=True)
    @patch.object(saas.ai, "employers_from_exa", return_value=[
        {"i": 0, "name": "Sportklinik A", "city": "München", "kind": "job"},
        {"i": 1, "name": "Sportverein B", "city": "München", "kind": "job"},
        {"i": 2, "name": "Sportklinik C", "city": "Berlin", "kind": "listing"},
        {"i": 999, "name": "Erfundene Firma", "city": "München", "kind": "listing"}])
    @patch.object(exa, "enabled_for", return_value=True)
    @patch.object(exa, "search", return_value=[
        {"url": "https://sport.jobs.personio.de/job/123", "title": "Sporttherapeut"},
        {"url": "https://verein.example.org/job/123", "title": "Trainer"},
        {"url": "https://klinik.example.org/jobs", "title": "Karriere"}])
    def test_seed_only_valid_employers_and_stable_careers(self, *_):
        found = saas.exa_research(Mock(), "pilot", PROFILE, SITES, 25)
        self.assertEqual(set(found), {"sportklinik a", "sportverein b"})
        self.assertEqual(found["sportklinik a"]["careers_url"], "https://sport.jobs.personio.de/")
        self.assertIsNone(found["sportverein b"]["careers_url"])
        self.assertEqual(found["sportverein b"]["website"], "https://verein.example.org")


if __name__ == "__main__":
    unittest.main()
