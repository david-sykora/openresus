"""PI-22: the udev rule is the text of the build, written with the right owner and mode; the install
refuses what it must refuse (no USB ids, a mistap, numbers out of range); without --install nothing
under /etc changes."""

import os
import stat
import unittest
from pathlib import Path

from support import TEMPLATE_PATH, Case, FakeRunner, helper, make_device, synthetic_taps

EXPECTED = (
    'ACTION=="add|change", SUBSYSTEM=="input", KERNEL=="event*", ATTRS{idVendor}=="1234", '
    'ATTRS{idProduct}=="abcd", ENV{LIBINPUT_CALIBRATION_MATRIX}="-1.24000 0.00000 1.10000 0.00000 1.11111 -0.05556"\n'
)
MATRIX = (-1.24, 0.0, 1.1, 0.0, 1.11111111, -0.05555555)
SWITCH = [["systemctl", "daemon-reload"], ["systemctl", "restart", "kiosk.service"]]


def mistap(taps):
    """The same run with the fifth tap far from its target (a finger on the wrong place)."""
    wrong = list(taps)
    wrong[4] = helper.RawPoint(wrong[0].x, wrong[8].y)
    return wrong


class RuleTextTests(unittest.TestCase):
    template = TEMPLATE_PATH.read_text(encoding="utf-8")

    def test_PI_22_the_rule_is_the_template_filled_in_with_one_line(self):
        text = helper.render_rule(self.template, "1234:abcd", helper.matrix_text(MATRIX))
        self.assertEqual(text, EXPECTED)
        self.assertEqual(text.count("\n"), 1)

    def test_PI_22_the_rule_is_the_text_the_build_writes_for_the_same_values(self):
        # The static suite runs the provisioning script of the build (91-touch-calibration.sh) for
        # these values and hands the file it wrote over; the two must be byte-identical.
        built = os.environ.get("CALIBRATE_BUILD_RULE")
        if not built:
            self.skipTest("CALIBRATE_BUILD_RULE is set by the static suite")
        device = os.environ["CALIBRATE_BUILD_DEVICE"]
        matrix = os.environ["CALIBRATE_BUILD_MATRIX"]
        mine = helper.render_rule(self.template, device, matrix).encode("utf-8")
        self.assertEqual(Path(built).read_bytes(), mine)

    def test_PI_22_trailing_newlines_of_the_template_do_not_matter_like_in_the_build(self):
        for ending in ("", "\n", "\n\n\n"):
            text = helper.render_rule(self.template.rstrip("\n") + ending, "1234:abcd", helper.matrix_text(MATRIX))
            self.assertEqual(text, EXPECTED)

    def test_PI_22_a_placeholder_that_is_left_is_refused(self):
        with self.assertRaises(helper.CalibrationError):
            helper.render_rule(self.template + "@OTHER@", "1234:abcd", "1 0 0 0 1 0")

    def test_PI_22_ids_and_matrix_are_checked_before_they_reach_the_rule(self):
        for usb_id in ("1234abcd", "1234:ABCD", "1234:abc", "12 4:abcd", "1234:abcd\n"):
            with self.assertRaises(helper.CalibrationError, msg=usb_id):
                helper.render_rule(self.template, usb_id, "1 0 0 0 1 0")
        for matrix in ("1 0 0 0 1", "1 0 0 0 1 0 0", "1  0 0 0 1 0", 'a 0 0 0 1 0', '1 0 0 0 1 "0', "1 0 0 0 1 0\nX"):
            with self.assertRaises(helper.CalibrationError, msg=matrix):
                helper.render_rule(self.template, "1234:abcd", matrix)

    def test_PI_22_the_template_of_the_image_has_the_three_placeholders_only(self):
        self.assertEqual(sorted(set(helper.PLACEHOLDER_PATTERN.findall(self.template))), ["@MATRIX@", "@PRODUCT@", "@VENDOR@"])


class InstallTests(Case):
    def fit(self, taps, device=None):
        return helper.fit_taps(taps, device or make_device())

    def test_PI_22_install_writes_the_rule_with_mode_0644_and_reloads_triggers_and_settles(self):
        host = self.make_host()
        device = make_device(node="/dev/input/event7")
        written = helper.install_rule(host, device, MATRIX)
        self.assertEqual(written, str(self.paths.rule))
        self.assertEqual(self.paths.rule.read_text(encoding="utf-8"), EXPECTED)
        self.assertEqual(stat.S_IMODE(self.paths.rule.stat().st_mode), 0o644)
        self.assertEqual(
            self.runner.commands,
            [
                ["udevadm", "control", "--reload"],
                ["udevadm", "trigger", "--action=change", "--name-match=/dev/input/event7"],
                ["udevadm", "settle", "--timeout=10"],
            ],
        )

    def test_PI_22_install_replaces_an_older_rule_and_leaves_no_temporary_file(self):
        host = self.make_host()
        self.paths.rule.parent.mkdir(parents=True)
        self.paths.rule.write_text("old\n")
        os.chmod(self.paths.rule, 0o600)
        helper.install_rule(host, make_device(), MATRIX)
        self.assertEqual(self.paths.rule.read_text(encoding="utf-8"), EXPECTED)
        self.assertEqual(stat.S_IMODE(self.paths.rule.stat().st_mode), 0o644)
        self.assertEqual([p.name for p in self.paths.rule.parent.iterdir()], [self.paths.rule.name])

    def test_PI_22_a_device_without_usb_ids_is_not_installed(self):
        host = self.make_host()
        with self.assertRaises(helper.CalibrationError):
            helper.install_rule(host, make_device(usb_id=None), MATRIX)
        self.assertFalse(self.paths.rule.exists())
        self.assertEqual(self.runner.commands, [])

    def test_PI_22_a_missing_template_stops_the_install(self):
        host = self.make_host()
        host.paths = helper.Paths(**{**self.paths.__dict__, "template": self.root / "missing.template"})
        with self.assertRaises(helper.CalibrationError):
            helper.install_rule(host, make_device(), MATRIX)
        self.assertFalse(self.paths.rule.exists())

    def test_PI_22_a_failing_udev_command_is_an_error(self):
        host = self.make_host(runner=FakeRunner(failing=("trigger",)))
        with self.assertRaises(helper.CalibrationError):
            helper.install_rule(host, make_device(), MATRIX)

    def test_PI_22_a_mistap_is_refused_for_install(self):
        result = self.fit(mistap(synthetic_taps()))
        self.assertGreater(result.max_percent, helper.MAX_RESIDUAL_PERCENT)
        problems = helper.fit_problems(result)
        self.assertEqual(len(problems), 1)
        self.assertIn("over 5 %", problems[0])

    def test_PI_22_the_limit_is_five_percent_of_the_width_or_the_height(self):
        under = helper.FitResult((1, 0, 0, 0, 1, 0), (), 5.0, 1.0)
        over = helper.FitResult((1, 0, 0, 0, 1, 0), (), 5.0001, 1.0)
        self.assertEqual(helper.fit_problems(under), [])
        self.assertEqual(len(helper.fit_problems(over)), 1)

    def test_PI_22_a_matrix_number_over_ten_is_refused(self):
        for matrix in ((10.5, 0, 0, 0, 1, 0), (1, 0, 0, 0, 1, -10.01)):
            self.assertEqual(len(helper.fit_problems(helper.FitResult(matrix, (), 0.0, 0.0))), 1)
        self.assertEqual(helper.fit_problems(helper.FitResult((10, 0, 0, 0, 1, -10), (), 0.0, 0.0)), [])


class WriteTests(Case):
    def test_PI_22_a_failed_write_leaves_no_temporary_file_and_no_rule(self):
        target = self.root / "etc/udev/rules.d/x.rules"
        with self.assertRaises(UnicodeEncodeError):
            helper.write_file_atomically(target, "\ud800", 0o644)  # cannot be encoded: the write fails
        self.assertEqual(list(target.parent.iterdir()), [])

    def test_PI_22_commands_run_without_a_shell_and_a_failure_names_the_command(self):
        helper.run_command(["true"])
        with self.assertRaises(helper.CalibrationError) as caught:
            helper.run_command(["sh", "-c", "echo oops >&2; exit 3"])
        self.assertIn("exited with 3: oops", str(caught.exception))
        with self.assertRaises(helper.CalibrationError):
            helper.run_command(["/nonexistent/program"])


class RunInstallTests(Case):
    def test_PI_22_run_with_install_writes_the_rule_and_the_kiosk_is_restarted_last(self):
        host = self.make_host(taps=synthetic_taps(), device=make_device(node="/dev/input/event7"))
        status = helper.main(["--install"], host)
        self.assertEqual(status, 0, self.err.getvalue())
        self.assertTrue(self.paths.rule.is_file())
        self.assertIn('ENV{LIBINPUT_CALIBRATION_MATRIX}="-1.23', self.paths.rule.read_text(encoding="utf-8"))
        commands = [" ".join(c) for c in self.runner.commands]
        self.assertEqual(commands[-1], "systemctl restart kiosk.service")
        self.assertLess(commands.index("udevadm settle --timeout=10"), len(commands) - 1)
        self.assertIn("Installed", self.out.getvalue())

    def test_PI_22_without_install_nothing_under_etc_changes(self):
        host = self.make_host(taps=synthetic_taps())
        self.assertEqual(helper.main([], host), 0, self.err.getvalue())
        self.assertFalse(self.paths.rule.parent.exists())
        self.assertFalse(any(c[0] == "udevadm" for c in self.runner.commands))
        self.assertIn("Nothing under /etc was changed", self.out.getvalue())

    def test_PI_22_a_device_without_usb_ids_prints_the_matrix_and_refuses_install(self):
        host = self.make_host(taps=synthetic_taps(), device=make_device(usb_id=None))
        status = helper.main(["--install"], host)
        self.assertEqual(status, 3)
        self.assertIn("Calibration matrix: -1.23", self.out.getvalue())
        self.assertIn("no USB ids", self.err.getvalue())
        self.assertIn("not installed", self.err.getvalue())
        self.assertNotIn("TOUCH_CALIBRATION", self.out.getvalue())
        self.assertFalse(self.paths.rule.exists())
        self.assertEqual(self.runner.commands, [*SWITCH, *SWITCH])

    def test_PI_22_without_usb_ids_and_without_install_the_matrix_is_printed_and_all_is_well(self):
        host = self.make_host(taps=synthetic_taps(), device=make_device(usb_id=None))
        self.assertEqual(helper.main([], host), 0)
        self.assertIn("Calibration matrix: -1.23", self.out.getvalue())
        self.assertIn("no lines for local.env", self.out.getvalue())

    def test_PI_22_a_mistap_run_is_refused_for_install(self):
        host = self.make_host(taps=mistap(synthetic_taps()))
        status = helper.main(["--install"], host)
        self.assertEqual(status, 3)
        self.assertIn("not installed: the largest residual is", self.err.getvalue())
        self.assertIn("over 5 %", self.err.getvalue())
        self.assertFalse(self.paths.rule.exists())
        self.assertFalse(any(c[0] == "udevadm" for c in self.runner.commands))
        self.assertNotIn("TOUCH_CALIBRATION", self.out.getvalue())
        self.assertIn("Nothing was installed", self.out.getvalue())
        self.assertFalse((self.paths.dropin_dir / helper.DROPIN_NAME).exists())

    def test_PI_22_a_failing_udev_step_ends_with_an_error_and_the_kiosk_is_restored(self):
        host = self.make_host(taps=synthetic_taps(), runner=FakeRunner(failing=("udevadm control",)))
        self.assertEqual(helper.main(["--install"], host), 1)
        self.assertIn("udevadm control --reload exited with 1", self.err.getvalue())
        self.assertFalse((self.paths.dropin_dir / helper.DROPIN_NAME).exists())
        self.assertEqual(self.runner.commands[-1], ["systemctl", "restart", "kiosk.service"])


if __name__ == "__main__":
    unittest.main()
