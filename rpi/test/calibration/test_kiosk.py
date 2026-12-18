"""PI-20: the runtime drop-in of the kiosk and its restore after a success, an error, a timeout, a signal,
and a failing switch; a run without root touches nothing."""

import os
import signal
import unittest

from support import KIOSK_UNIT_PATH, PAGE_PATH, Case, FakeRunner, helper, synthetic_taps

SWITCH = [["systemctl", "daemon-reload"], ["systemctl", "restart", "kiosk.service"]]


class DropinTests(unittest.TestCase):
    unit = KIOSK_UNIT_PATH.read_text(encoding="utf-8")

    def test_PI_20_the_command_line_of_the_unit_is_joined_over_the_continuation_lines(self):
        command = helper.kiosk_command(self.unit)
        self.assertTrue(command.startswith("/usr/bin/cage -d -- /usr/bin/chromium --kiosk "))
        self.assertTrue(command.endswith(" http://localhost/"))
        self.assertNotIn("\\", command)
        self.assertNotIn("ExecStartPre", command)

    def test_PI_20_the_dropin_resets_the_command_and_opens_the_target_page_only(self):
        url = PAGE_PATH.as_uri()
        text = helper.dropin_text(self.unit, url)
        lines = text.splitlines()
        self.assertIn("[Service]", lines)
        self.assertIn("ExecStart=", lines)
        command = helper.kiosk_command(self.unit)
        self.assertIn(f"ExecStart={command[: -len('http://localhost/')]}{url}", lines)
        self.assertEqual(sum(line.startswith("ExecStart=") for line in lines), 2)
        self.assertNotIn("http://localhost/", text)

    def test_PI_20_a_unit_without_exec_start_is_refused(self):
        with self.assertRaises(helper.CalibrationError):
            helper.dropin_text("[Service]\nType=simple\n", "file:///x")

    def test_PI_20_a_command_line_that_does_not_end_with_the_home_page_is_refused(self):
        with self.assertRaises(helper.CalibrationError) as caught:
            helper.dropin_text("[Service]\nExecStart=/usr/bin/cage -- /usr/bin/chromium http://example.invalid/\n", "file:///x")
        self.assertIn("changed by hand", str(caught.exception))

    def test_PI_20_the_page_is_a_file_url(self):
        self.assertTrue(PAGE_PATH.as_uri().startswith("file:///"))


class SessionTests(Case):
    def session(self, host, body):
        kiosk = helper.Kiosk(host)
        text = kiosk.prepare()
        with helper.kiosk_on_target_page(kiosk, text):
            body(kiosk)
        return kiosk

    def test_PI_20_the_dropin_exists_inside_the_run_and_is_gone_after_it(self):
        host = self.make_host()
        seen = []
        kiosk = self.session(host, lambda kiosk: seen.append(kiosk.dropin.exists()))
        self.assertEqual(seen, [True])
        self.assertFalse(kiosk.dropin.exists())
        self.assertEqual(self.runner.commands, SWITCH + SWITCH)
        self.assertEqual(kiosk.restore_problems, [])
        self.assertIn("home page again", self.out.getvalue())

    def test_PI_20_the_dropin_is_restored_after_an_error(self):
        host = self.make_host()
        with self.assertRaises(ValueError):
            self.session(host, lambda kiosk: (_ for _ in ()).throw(ValueError("boom")))
        self.assertFalse((self.paths.dropin_dir / helper.DROPIN_NAME).exists())
        self.assertEqual(self.runner.commands, SWITCH + SWITCH)

    def test_PI_20_sigterm_in_the_run_restores_the_kiosk(self):
        host = self.make_host()
        with self.assertRaises(helper.Interrupted) as caught:
            self.session(host, lambda kiosk: os.kill(os.getpid(), signal.SIGTERM))
        self.assertEqual(str(caught.exception), "SIGTERM")
        self.assertFalse((self.paths.dropin_dir / helper.DROPIN_NAME).exists())
        self.assertEqual(self.runner.commands, SWITCH + SWITCH)

    def test_PI_20_ctrl_c_and_hangup_restore_the_kiosk_too(self):
        for number in (signal.SIGINT, signal.SIGHUP):
            host = self.make_host()
            with self.assertRaises(helper.Interrupted):
                self.session(host, lambda kiosk, number=number: os.kill(os.getpid(), number))
            self.assertFalse((self.paths.dropin_dir / helper.DROPIN_NAME).exists())
            self.assertEqual(self.runner.commands, SWITCH + SWITCH)

    def test_PI_20_a_second_signal_does_not_stop_the_restore(self):
        host = self.make_host()
        original = self.runner

        def signalling_runner(arguments):
            original(arguments)
            if len(original.commands) == 3:  # the first command of the restore
                os.kill(os.getpid(), signal.SIGTERM)

        host.run = signalling_runner
        with self.assertRaises(helper.Interrupted):
            self.session(host, lambda kiosk: os.kill(os.getpid(), signal.SIGINT))
        self.assertEqual(original.commands, SWITCH + SWITCH)

    def test_PI_20_the_handler_raises_for_the_first_signal_only(self):
        handler = helper.interrupt_once()
        with self.assertRaises(helper.Interrupted) as caught:
            handler(signal.SIGINT, None)
        self.assertEqual(str(caught.exception), "SIGINT")
        handler(signal.SIGTERM, None)  # a second signal during the unwinding does nothing
        with self.assertRaises(helper.Interrupted):
            helper.interrupt_once()(signal.SIGHUP, None)  # every run has a handler of its own

    def test_PI_20_signal_handlers_are_put_back_after_the_run(self):
        before = signal.getsignal(signal.SIGTERM)
        self.session(self.make_host(), lambda kiosk: None)
        self.assertEqual(signal.getsignal(signal.SIGTERM), before)

    def test_PI_20_a_failing_switch_is_still_restored(self):
        host = self.make_host()
        calls = []

        def failing_once(arguments):
            calls.append(list(arguments))
            if len(calls) == 2:
                raise helper.CalibrationError("systemctl restart kiosk.service exited with 1: simulated")

        host.run = failing_once
        with self.assertRaises(helper.CalibrationError):
            self.session(host, lambda kiosk: None)
        self.assertEqual(calls, SWITCH + SWITCH)
        self.assertFalse((self.paths.dropin_dir / helper.DROPIN_NAME).exists())

    def test_PI_20_a_failing_restore_step_does_not_skip_the_next_ones_and_is_reported(self):
        host = self.make_host(runner=FakeRunner(failing=("daemon-reload",)))
        kiosk = helper.Kiosk(host)
        kiosk.restore()
        self.assertEqual([c[1] for c in self.runner.commands], ["daemon-reload", "restart"])
        self.assertEqual(len(kiosk.restore_problems), 1)
        self.assertIn("not restored completely", self.err.getvalue())
        self.assertNotIn("home page again", self.out.getvalue())

    def test_PI_20_restore_without_a_dropin_is_fine(self):
        host = self.make_host()
        kiosk = helper.Kiosk(host)
        kiosk.restore()
        self.assertEqual(kiosk.restore_problems, [])

    def test_PI_20_a_missing_page_stops_before_the_kiosk_is_touched(self):
        host = self.make_host()
        host.paths = helper.Paths(**{**self.paths.__dict__, "page": self.root / "missing.html"})
        with self.assertRaises(helper.CalibrationError):
            helper.Kiosk(host).prepare()
        self.assertEqual(self.runner.commands, [])

    def test_PI_20_a_missing_unit_stops_before_the_kiosk_is_touched(self):
        host = self.make_host()
        host.paths = helper.Paths(**{**self.paths.__dict__, "kiosk_unit": self.root / "missing.service"})
        with self.assertRaises(helper.CalibrationError):
            helper.Kiosk(host).prepare()
        self.assertEqual(self.runner.commands, [])


class FailureTests(Case):
    def test_PI_20_a_drop_in_that_cannot_be_written_is_an_error_naming_the_file(self):
        host = self.make_host()
        blocker = self.root / "blocked"
        blocker.write_text("a file, not a folder")
        host.paths = helper.Paths(**{**self.paths.__dict__, "dropin_dir": blocker / "kiosk.service.d"})
        self.assertEqual(helper.main([], host), 1)
        self.assertIn("cannot write the kiosk drop-in", self.err.getvalue())
        self.assertEqual(self.runner.commands, [["systemctl", "daemon-reload"], ["systemctl", "restart", "kiosk.service"]])

    def test_PI_20_an_unexpected_file_error_ends_the_run_and_the_kiosk_is_restored(self):
        host = self.make_host(taps=synthetic_taps())

        def broken(_device):
            raise OSError("simulated device error")

        host.open_events = broken
        self.assertEqual(helper.main([], host), 1)
        self.assertIn("simulated device error", self.err.getvalue())
        self.assertEqual(self.runner.commands, SWITCH + SWITCH)
        self.assertFalse((self.paths.dropin_dir / helper.DROPIN_NAME).exists())


class RootTests(Case):
    def test_PI_20_a_run_without_root_stops_with_a_message_before_the_kiosk_is_touched(self):
        host = self.make_host(taps=synthetic_taps(), euid=1000)
        status = helper.main([], host)
        self.assertEqual(status, 2)
        self.assertIn("must run as root: sudo openresus-calibrate-touch", self.err.getvalue())
        self.assertEqual(self.runner.commands, [])
        self.assertFalse(self.paths.dropin_dir.exists())

    def test_PI_20_a_timed_out_run_restores_the_kiosk(self):
        host = self.make_host(taps=synthetic_taps()[:3])
        status = helper.main(["--timeout", "20"], host)
        self.assertEqual(status, 1)
        self.assertIn("timeout after 20 s with 3 of 9 taps; no matrix computed", self.err.getvalue())
        self.assertEqual(self.runner.commands, SWITCH + SWITCH)
        self.assertFalse((self.paths.dropin_dir / helper.DROPIN_NAME).exists())
        self.assertTrue(self.source.closed)

    def test_PI_20_no_device_stops_before_the_kiosk_is_touched(self):
        host = self.make_host()
        host.list_devices = lambda _paths: []
        self.assertEqual(helper.main([], host), 2)
        self.assertEqual(self.runner.commands, [])


if __name__ == "__main__":
    unittest.main()
