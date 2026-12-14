"""Zugriff auf Supabase (REST) und Normalisierung von Stellentiteln, gemeinsam für den Worker (saas.py)."""
from __future__ import annotations

import json
import re
import time

import requests

RETRY_STATUS = {429, 500, 502, 503, 504}


def _send(method, url, **kw):
    """Anfrage an Supabase mit Wiederholung bei kurzen Störungen (Verbindung weg, Zeitlimit, 5xx, 429). Alle
    Schreibwege hier sind wiederholbar (upsert, ignore, patch, delete): ein zweiter Versuch ändert nichts doppelt."""
    for attempt in range(3):
        try:
            r = requests.request(method, url, **kw)
        except (requests.ConnectionError, requests.Timeout):
            if attempt == 2:
                raise
        else:
            if r.status_code not in RETRY_STATUS or attempt == 2:
                return r
        time.sleep(2 * attempt + 1)


class DB:
    def __init__(self, url, key):
        self.base = url.rstrip("/") + "/rest/v1"
        self.h = {"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"}

    def get(self, table, query="", most=None):
        """Alle Zeilen (seitenweise je 1000); most: höchstens so viele (statt limit=, das sich mit Range beißt)."""
        out, start = [], 0
        while True:
            if most is not None and len(out) >= most:
                return out[:most]
            r = _send("GET", f"{self.base}/{table}?{query}", headers=self.h | {"Range": f"{start}-{start + 999}"},
                             timeout=60)
            r.raise_for_status()
            rows = r.json()
            out += rows
            if len(rows) < 1000:
                return out
            start += 1000

    @staticmethod
    def _unique(rows, on_conflict):
        """Doppelte Schlüssel in einer Sendung lehnt Postgres ab ("cannot affect row a second time"): je Schlüssel
        bleibt die letzte Zeile, wie es bei zwei Sendungen nacheinander auch wäre."""
        keys = [k.strip() for k in on_conflict.split(",")]
        seen = {}
        for row in rows:
            seen[tuple(row.get(k) for k in keys)] = row
        return list(seen.values())

    def upsert(self, table, rows, on_conflict):
        rows = self._unique(rows, on_conflict)
        for i in range(0, len(rows), 500):
            r = _send("POST", f"{self.base}/{table}?on_conflict={on_conflict}",
                              headers=self.h | {"Prefer": "resolution=merge-duplicates,return=minimal"},
                              data=json.dumps(rows[i:i + 500], default=str), timeout=60)
            if r.status_code >= 300:
                raise RuntimeError(f"Supabase {table}: {r.status_code} {r.text[:300]}")

    def insert_ignore(self, table, rows, on_conflict):
        rows = self._unique(rows, on_conflict)
        for i in range(0, len(rows), 500):
            r = _send("POST", f"{self.base}/{table}?on_conflict={on_conflict}",
                              headers=self.h | {"Prefer": "resolution=ignore-duplicates,return=minimal"},
                              data=json.dumps(rows[i:i + 500], default=str), timeout=60)
            if r.status_code >= 300:
                raise RuntimeError(f"Supabase {table}: {r.status_code} {r.text[:300]}")

    def delete(self, table, query):
        if not query:
            raise ValueError("delete ohne Filter")
        r = _send("DELETE", f"{self.base}/{table}?{query}", headers=self.h | {"Prefer": "return=minimal"}, timeout=60)
        if r.status_code >= 300:
            raise RuntimeError(f"Supabase {table}: {r.status_code} {r.text[:300]}")

    def rpc(self, fn, args):
        r = _send("POST", f"{self.base}/rpc/{fn}", headers=self.h, data=json.dumps(args, default=str), timeout=120)
        if r.status_code >= 300:
            raise RuntimeError(f"Supabase rpc {fn}: {r.status_code} {r.text[:300]}")
        return r.json()

    def patch(self, table, query, values):
        r = _send("PATCH", f"{self.base}/{table}?{query}", headers=self.h | {"Prefer": "return=minimal"},
                           data=json.dumps(values, default=str), timeout=60)
        if r.status_code >= 300:
            raise RuntimeError(f"Supabase {table}: {r.status_code} {r.text[:300]}")


# ---------------------------------------------------------------- Bewertung

def norm_title(t: str) -> str:
    t = t.lower()
    t = re.sub(r"\((?:[mwdfx]|gn|all genders?)[^)]*\)|\b[mwdfx]/[mwdfx]/[mwdfx]\b|all genders|\*", " ", t)
    t = re.sub(r"[^a-z0-9äöüß]+", " ", t)
    return re.sub(r"\s+", " ", t).strip()
