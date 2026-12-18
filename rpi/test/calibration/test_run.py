"""PI-23: whole runs on synthetic devices (a mirrored X axis with the range 184..3932, a multitouch panel,
an absolute pointer, one mistap), the event source on a real file descriptor and the command line."""

import contextlib
import io
import os
import signal
import unittest

from support import Case, FakeRunner, event_bytes, helper, make_device, synthetic_taps, tap_events


class RunTests(Case):
    def test_PI_23_a_mirrored_x_axis_run_prints_the_matrix_residuals_and_the_two_lines(self):
        host = self.make_host(taps=synthetic_taps())
        status = helper.main([], host)
        self.assertEqual(status, 0, self.err.getvalue())
        out = self.out.getvalue()
        self.assertRegex(out, r"Calibration matrix: -1\.2[34]\d* 0\.00\d* 1\.[01]\d* 0\.00\d* 1\.11\d* -0\.05\d*")
        self.assertIn("TOUCH_CALIBRATION_DEVICE=1234:abcd", out)
        self.assertRegex(out, r"TOUCH_CALIBRATION_MATRIX=-1\.2[34]\d+ ")
        self.assertIn("Largest residual 0.0", out)
        self.assertIn("display mode 1920x1080", out)
        self.assertEqual(self.err.getvalue(), "")
        self.assertEqual(self.runner.commands, [*_switch(), *_switch()])

    def test_PI_23_the_matrix_in_the_output_is_near_minus_1_24_and_the_residuals_near_zero(self):
        host = self.make_host(taps=synthetic_taps())
        helper.main([], host)
        line = next(l for l in self.out.getvalue().splitlines() if l.startswith("Calibration matrix:"))
        numbers = [float(n) for n in line.split(": ")[1].split(" ")]
        self.assertAlmostEqual(numbers[0], -1.24, delta=0.01)
        for row in (l for l in self.out.getvalue().splitlines() if "target" in l and " x " in l):
            self.assertIn("0.0", row)

    def test_PI_23_the_taps_are_reported_one_by_one(self):
        host = self.make_host(taps=synthetic_taps())
        helper.main([], host)
        out = self.out.getvalue()
        for number in range(1, 10):
            self.assertIn(f"tap {number}/9 recorded", out)

    def test_PI_23_a_run_without_display_size_prints_percent_only(self):
        host = self.make_host(taps=synthetic_taps(), size=None)
        self.assertEqual(helper.main([], host), 0)
        self.assertNotIn(" px", self.out.getvalue())

    def test_PI_23_a_multitouch_panel_gives_the_same_matrix(self):
        host = self.make_host(taps=synthetic_taps(), device=make_device(multitouch=True))
        self.assertEqual(helper.main([], host), 0, self.err.getvalue())
        self.assertIn("TOUCH_CALIBRATION_MATRIX=-1.2", self.out.getvalue())

    def test_PI_23_an_absolute_pointer_with_the_left_button_gives_the_same_matrix(self):
        host = self.make_host(taps=synthetic_taps(), device=make_device(button=helper.BTN_LEFT))
        self.assertEqual(helper.main([], host), 0, self.err.getvalue())
        self.assertIn("TOUCH_CALIBRATION_MATRIX=-1.2", self.out.getvalue())

    def test_PI_23_one_mistap_gives_a_warning_and_no_lines_for_local_env(self):
        taps = synthetic_taps()
        taps[4] = helper.RawPoint(taps[0].x, taps[8].y)
        host = self.make_host(taps=taps)
        self.assertEqual(helper.main([], host), 3)
        self.assertIn("warning: the largest residual is", self.err.getvalue())
        self.assertNotIn("TOUCH_CALIBRATION", self.out.getvalue())
        self.assertEqual(self.runner.commands, [*_switch(), *_switch()])

    def test_PI_23_taps_that_do_not_span_the_screen_end_with_an_error_and_the_kiosk_back(self):
        host = self.make_host(taps=[helper.RawPoint(1000, 1000)] * 9)
        self.assertEqual(helper.main([], host), 1)
        self.assertIn("do not span the screen", self.err.getvalue())
        self.assertEqual(self.runner.commands, [*_switch(), *_switch()])

    def test_PI_23_fewer_than_nine_taps_give_the_timeout_message_and_no_matrix(self):
        host = self.make_host(taps=synthetic_taps()[:5])
        self.assertEqual(helper.main(["--timeout", "45"], host), 1)
        self.assertIn("timeout after 45 s with 5 of 9 taps; no matrix computed", self.err.getvalue())
        self.assertNotIn("Calibration matrix", self.out.getvalue())

    def test_PI_23_a_signal_while_waiting_for_taps_restores_the_kiosk(self):
        host = self.make_host(batches=[[]])
        original = self.source.read

        def read_then_signal(timeout):
            if not self.source.batches:
                os.kill(os.getpid(), signal.SIGTERM)
            return original(timeout)

        self.source.read = read_then_signal
        self.assertEqual(helper.main([], host), 130)
        self.assertIn("interrupted by SIGTERM", self.err.getvalue())
        self.assertEqual(self.runner.commands, [*_switch(), *_switch()])
        self.assertTrue(self.source.closed)

    def test_PI_23_a_restore_that_fails_makes_the_run_fail(self):
        class FailsOnRestart(FakeRunner):
            def __call__(self, arguments):
                super().__call__(arguments)
                if len(self.commands) == 4:
                    raise helper.CalibrationError("systemctl restart kiosk.service exited with 1: simulated")

        host = self.make_host(taps=synthetic_taps(), runner=FailsOnRestart())
        self.assertEqual(helper.main([], host), 1)
        self.assertIn("not restored completely", self.err.getvalue())


def _switch():
    return [["systemctl", "daemon-reload"], ["systemctl", "restart", "kiosk.service"]]


class EventSourceTests(unittest.TestCase):
    def setUp(self):
        self.read_fd, self.write_fd = os.pipe()
        self.addCleanup(lambda: [os.close(fd) for fd in (self.write_fd,) if fd >= 0])
        self.source = helper.EventSource(self.read_fd)
        self.addCleanup(self.close_source)

    def close_source(self):
        try:
            self.source.close()
        except OSError:
            pass  # the test closed it already

    def test_PI_23_events_written_to_the_device_are_read(self):
        os.write(self.write_fd, event_bytes(tap_events(helper.RawPoint(5, 6))))
        events = self.source.read(1.0)
        self.assertEqual(len(events), 6)
        self.assertEqual(events[0], helper.InputEvent(helper.EV_ABS, helper.ABS_X, 5))

    def test_PI_23_nothing_to_read_returns_after_the_timeout_with_no_events(self):
        self.assertEqual(self.source.read(0.01), [])

    def test_PI_23_a_record_split_between_two_reads_is_joined(self):
        data = event_bytes(tap_events(helper.RawPoint(5, 6)))
        os.write(self.write_fd, data[:10])
        self.assertEqual(self.source.read(1.0), [])
        os.write(self.write_fd, data[10:])
        self.assertEqual(len(self.source.read(1.0)), 6)

    def test_PI_23_a_closed_device_is_an_error(self):
        os.close(self.write_fd)
        self.write_fd = -1
        with self.assertRaises(helper.CalibrationError):
            self.source.read(1.0)


class CommandLineTests(unittest.TestCase):
    def parse(self, *arguments):
        return helper.build_parser().parse_args(arguments)

    def test_PI_23_defaults(self):
        arguments = self.parse()
        self.assertIsNone(arguments.device)
        self.assertFalse(arguments.install)
        self.assertEqual(arguments.timeout, 120)

    def test_PI_23_options(self):
        arguments = self.parse("--device", "/dev/input/event4", "--install", "--timeout", "30")
        self.assertEqual((arguments.device, arguments.install, arguments.timeout), ("/dev/input/event4", True, 30))

    def test_PI_23_a_timeout_must_be_a_whole_number_of_at_least_one(self):
        for bad in ("0", "-3", "abc", "1.5", ""):
            with self.assertRaises(SystemExit, msg=bad), contextlib.redirect_stderr(io.StringIO()):
                helper.build_parser().parse_args(["--timeout", bad])

    def test_PI_23_unknown_options_are_refused(self):
        with self.assertRaises(SystemExit), contextlib.redirect_stderr(io.StringIO()):
            helper.build_parser().parse_args(["--force"])


if __name__ == "__main__":
    unittest.main()
