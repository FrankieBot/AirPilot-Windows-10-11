"""Read-back of capture exclusion for AirPilot's own windows, against made-up window handles. No real window is touched."""
import io
import json
import unittest
from pathlib import Path
from unittest.mock import patch

from desktop import live_shield as shield

CONTRACT = json.loads((Path(__file__).parent / "live-contract.json").read_text(encoding="utf-8"))["shield"]


class ShieldTest(unittest.TestCase):
    def test_a_window_counts_as_excluded_only_when_windows_reports_exactly_that_setting(self):
        for case in CONTRACT["affinity"]:
            self.assertEqual(shield.check(lambda handle: case["value"], [5]), [case["excluded"]], case)

    def test_each_window_gets_its_own_answer_in_the_order_asked(self):
        seen = []

        def read(handle):
            seen.append(handle)
            return shield.EXCLUDED if handle == 65538 else 0

        self.assertEqual(shield.check(read, [65538, 4295098116]), [True, False])
        self.assertEqual(seen, [65538, 4295098116])

    def test_a_read_that_fails_is_not_a_confirmation(self):
        def read(handle):
            raise OSError("no such window")

        self.assertEqual(shield.check(read, [5, 6]), [False, False])

    def test_reads_the_handles_the_way_live_sends_them(self):
        self.assertEqual(shield.parse(CONTRACT["request"]), CONTRACT["handles"])

    def test_refuses_anything_that_is_not_a_short_list_of_window_handles(self):
        bad = (None, [], "x", {}, {"windows": None}, {"windows": []}, {"windows": "65538"}, {"windows": [65538]},
               {"windows": ["0"]}, {"windows": ["-5"]}, {"windows": ["12a"]}, {"windows": [" 12"]}, {"windows": ["٣"]},
               {"windows": [True]}, {"windows": [None]}, {"windows": ["1"] * (shield.MAX_WINDOWS + 1)},
               {"windows": [str(2 ** 64)]}, {"windows": ["1" * 40]})
        for data in bad:
            with self.assertRaises(ValueError, msg=repr(data)):
                shield.parse(data)

    def test_accepts_as_many_windows_as_the_limit(self):
        self.assertEqual(len(shield.parse({"windows": ["7"] * shield.MAX_WINDOWS})), shield.MAX_WINDOWS)

    def run_main(self, raw, platform="win32", read=None):
        stdin = io.TextIOWrapper(io.BytesIO(raw), encoding="cp1252")
        out = io.StringIO()
        with patch.object(shield.sys, "platform", platform), patch.object(shield.sys, "stdin", stdin), \
                patch.object(shield.sys, "stdout", out), patch.object(shield, "reader", lambda: read):
            shield.main()
        self.assertTrue(out.getvalue().isascii())
        return json.loads(out.getvalue())

    def test_the_entry_answers_one_yes_or_no_per_window_and_nothing_else(self):
        answer = self.run_main(json.dumps(CONTRACT["request"]).encode("utf-8"),
                               read=lambda handle: shield.EXCLUDED if handle == 65538 else 1)
        self.assertEqual(answer, {"ok": True, "excluded": [True, False]})

    def test_the_entry_says_so_when_it_is_not_windows_or_the_request_is_not_valid(self):
        request = json.dumps(CONTRACT["request"]).encode("utf-8")
        elsewhere = self.run_main(request, platform="linux", read=lambda handle: shield.EXCLUDED)
        self.assertEqual(elsewhere["ok"], False)
        self.assertNotIn("excluded", elsewhere)
        for raw in (b"no es json", b"{}", json.dumps({"windows": ["x"]}).encode("utf-8")):
            answer = self.run_main(raw, read=lambda handle: shield.EXCLUDED)
            self.assertEqual(answer["ok"], False, raw)
            self.assertNotIn("excluded", answer)

    def test_the_entry_fails_closed_when_windows_cannot_be_asked(self):
        def broken():
            raise OSError("user32 missing")

        stdin = io.TextIOWrapper(io.BytesIO(json.dumps(CONTRACT["request"]).encode("utf-8")), encoding="cp1252")
        out = io.StringIO()
        with patch.object(shield.sys, "platform", "win32"), patch.object(shield.sys, "stdin", stdin), \
                patch.object(shield.sys, "stdout", out), patch.object(shield, "reader", broken):
            shield.main()
        answer = json.loads(out.getvalue())
        self.assertEqual(answer["ok"], False)
        self.assertNotIn("excluded", answer)


if __name__ == "__main__":
    unittest.main()
