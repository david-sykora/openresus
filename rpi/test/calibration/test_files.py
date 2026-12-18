"""PI-18: the helper and the target page as files: the interpreter line, the standard library only, the
options in --help, and a page that makes no request and loads nothing from outside."""

import ast
import base64
import hashlib
import re
import sys
import unittest

from support import HELPER_PATH, PAGE_PATH, helper


class HelperFileTests(unittest.TestCase):
    source = HELPER_PATH.read_text(encoding="utf-8")

    def test_PI_18_the_helper_starts_with_the_interpreter_of_the_image(self):
        self.assertEqual(self.source.splitlines()[0], "#!/usr/bin/python3")

    def test_PI_18_the_helper_imports_the_standard_library_only(self):
        modules = set()
        for node in ast.walk(ast.parse(self.source)):
            if isinstance(node, ast.Import):
                modules.update(alias.name.split(".")[0] for alias in node.names)
            elif isinstance(node, ast.ImportFrom) and node.module and node.level == 0:
                modules.add(node.module.split(".")[0])
        self.assertTrue(modules)
        self.assertEqual(sorted(modules - set(sys.stdlib_module_names)), [])

    def test_PI_18_help_describes_the_three_options_and_the_default_timeout(self):
        text = helper.build_parser().format_help()
        for option in ("--device", "--install", "--timeout", "/dev/input/eventN", "SECONDS", "(default 120)"):
            self.assertIn(option, text)
        self.assertIn("always restored", text)
        self.assertIn("no option to skip these checks", text)

    def test_PI_18_there_is_no_option_that_skips_the_install_checks(self):
        options = {action.option_strings[-1] for action in helper.build_parser()._actions if action.option_strings}
        self.assertEqual(options, {"--help", "--device", "--install", "--timeout"})

    def test_PI_18_no_shell_is_used_to_run_programs(self):
        self.assertNotIn("shell=True", self.source)
        self.assertNotIn("os.system", self.source)


class PageTests(unittest.TestCase):
    page = PAGE_PATH.read_text(encoding="utf-8")

    def inline(self, tag):
        found = re.findall(rf"<{tag}>(.*?)</{tag}>", self.page, re.S)
        self.assertEqual(len(found), 1, f"one inline <{tag}>")
        return found[0]

    @staticmethod
    def digest(text):
        return base64.b64encode(hashlib.sha256(text.encode("utf-8")).digest()).decode("ascii")

    def test_PI_18_the_page_makes_no_network_request_and_loads_nothing_from_outside(self):
        self.assertNotRegex(self.page, r"https?://")
        self.assertNotRegex(self.page, r"\b(src|href|action|srcset)\s*=")
        self.assertNotRegex(self.page, r"@import|url\(")
        for call in ("fetch(", "XMLHttpRequest", "WebSocket", "sendBeacon", "import(", "innerHTML", "document.write"):
            self.assertNotIn(call, self.page)

    def test_PI_18_the_content_security_policy_allows_only_the_two_inline_blocks_by_hash(self):
        policy = re.search(r'http-equiv="Content-Security-Policy"\s+content="([^"]+)"', self.page)
        self.assertIsNotNone(policy)
        directives = dict(part.strip().split(" ", 1) for part in policy.group(1).split(";"))
        self.assertEqual(directives["default-src"], "'none'")
        self.assertEqual(directives["style-src"], f"'sha256-{self.digest(self.inline('style'))}'")
        self.assertEqual(directives["script-src"], f"'sha256-{self.digest(self.inline('script'))}'")
        self.assertEqual(set(directives), {"default-src", "style-src", "script-src"})

    def test_PI_18_the_page_shows_nine_targets_a_progress_text_and_an_instruction(self):
        script = self.inline("script")
        self.assertIn("var columns = [5, 50, 95];", script)
        self.assertIn("var rows = [5, 50, 95];", script)
        self.assertIn('" / "', script)
        self.assertIn("pointerup", script)
        self.assertIn("Tap the centre of the target.", script)
        self.assertIn('id="progress"', self.page)
        self.assertIn('id="target"', self.page)

    def test_PI_21_the_page_waits_at_least_the_settle_time_of_the_helper_before_the_first_target(self):
        script = self.inline("script")
        found = re.search(r"var waitSeconds = ([0-9]+);", script)
        self.assertIsNotNone(found)
        self.assertGreaterEqual(int(found.group(1)), helper.PAGE_SETTLE_SECONDS)
        self.assertIn("waitSeconds * 1000", script)
        # No target and no counter while it waits, and a tap during the wait does not count.
        self.assertIn("var ready = false;", script)
        self.assertIn("if (ready && event.isPrimary && index < targets.length)", script)
        self.assertIn('progress.textContent = "Please wait";', script)
        self.assertIn("Do not tap yet. The first target appears in a few seconds.", script)
        self.assertIn("ready = true;", script)

    def test_PI_18_the_page_is_an_english_html5_page_with_a_title(self):
        self.assertTrue(self.page.startswith("<!doctype html>"))
        self.assertIn('<html lang="en">', self.page)
        self.assertIn("<title>Touch calibration</title>", self.page)


if __name__ == "__main__":
    unittest.main()
