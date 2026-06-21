from __future__ import annotations

import unittest
from pathlib import Path

from shushinga_catalog import ShushingaCatalog


class ShushingaCatalogTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.catalog = ShushingaCatalog(Path(__file__).parents[1] / "seeds" / "shushinga_megamix.csv")

    def test_import_builds_album_catalog(self) -> None:
        profile = self.catalog.profile()
        self.assertGreater(profile["album_count"], 900)
        self.assertGreater(profile["deep_cut_count"], 150)

    def test_session_seed_changes_crate_order(self) -> None:
        first = [album["id"] for album in self.catalog.shelves("visit-one")[0]["albums"]]
        repeated = [album["id"] for album in self.catalog.shelves("visit-one")[0]["albums"]]
        second = [album["id"] for album in self.catalog.shelves("visit-two")[0]["albums"]]
        self.assertEqual(first, repeated)
        self.assertNotEqual(first, second)

    def test_shelves_are_album_first(self) -> None:
        shelf = self.catalog.shelves("album-check")[0]
        album = shelf["albums"][0]
        self.assertIn("tracks", album)
        self.assertIn("track_count_in_megamix", album)
        self.assertNotIn("preview_url", album)


if __name__ == "__main__":
    unittest.main()
