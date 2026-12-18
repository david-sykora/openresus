"""PI-21: parsing of input_event records, the taps, the normalisation, the fit, the residuals and the
text that the helper prints (the matrix, the two local.env lines)."""

import os
import re
import unittest
from pathlib import Path

from support import (
    RANGE,
    Case,
    FakeClock,
    FakeSource,
    event_bytes,
    helper,
    make_device,
    raw_for_target,
    synthetic_taps,
    tap_events,
)

# The rule of PI-12 for TOUCH_CALIBRATION_MATRIX, written again here on purpose (not imported).
MATRIX_VALUE = re.compile(r"^-?[0-9]+(\.[0-9]{1,6})?( -?[0-9]+(\.[0-9]{1,6})?){5}$")
DEVICE_VALUE = re.compile(r"^[0-9a-f]{4}:[0-9a-f]{4}$")


class EventTests(unittest.TestCase):
    def test_PI_21_parses_input_event_records(self):
        events, rest = helper.parse_events(event_bytes([helper.InputEvent(3, 53, -7), helper.InputEvent(0, 0, 0)]))
        self.assertEqual(events, [helper.InputEvent(3, 53, -7), helper.InputEvent(0, 0, 0)])
        self.assertEqual(rest, b"")

    def test_PI_21_keeps_the_bytes_of_an_incomplete_record(self):
        data = event_bytes([helper.InputEvent(1, 330, 1)])
        events, rest = helper.parse_events(data + data[:5])
        self.assertEqual(len(events), 1)
        self.assertEqual(rest, data[:5])
        events, rest = helper.parse_events(rest + data[5:])
        self.assertEqual(events, [helper.InputEvent(1, 330, 1)])
        self.assertEqual(rest, b"")

    def test_PI_21_record_size_is_the_native_input_event(self):
        self.assertEqual(helper.EVENT_SIZE, 24 if struct_long_size() == 8 else 16)

    def test_PI_21_no_bytes_no_events(self):
        self.assertEqual(helper.parse_events(b""), ([], b""))


def struct_long_size():
    import struct

    return struct.calcsize("l")


class TapTests(unittest.TestCase):
    def feed_all(self, tracker, events):
        return [point for point in (tracker.feed(event) for event in events) if point is not None]

    def test_PI_21_one_point_per_release_with_the_last_position(self):
        tracker = helper.TapTracker(False, helper.BTN_TOUCH)
        events = tap_events(helper.RawPoint(500, 600)) + tap_events(helper.RawPoint(1500, 2600))
        self.assertEqual(self.feed_all(tracker, events), [helper.RawPoint(500, 600), helper.RawPoint(1500, 2600)])

    def test_PI_21_a_moving_finger_counts_where_it_is_lifted(self):
        tracker = helper.TapTracker(False, helper.BTN_TOUCH)
        e = helper.InputEvent
        events = [
            e(helper.EV_ABS, helper.ABS_X, 10), e(helper.EV_ABS, helper.ABS_Y, 20),
            e(helper.EV_KEY, helper.BTN_TOUCH, 1), e(helper.EV_SYN, 0, 0),
            e(helper.EV_ABS, helper.ABS_X, 30), e(helper.EV_ABS, helper.ABS_Y, 40), e(helper.EV_SYN, 0, 0),
            e(helper.EV_KEY, helper.BTN_TOUCH, 0), e(helper.EV_SYN, 0, 0),
        ]  # fmt: skip
        self.assertEqual(self.feed_all(tracker, events), [helper.RawPoint(30, 40)])

    def test_PI_21_position_in_the_release_frame_counts(self):
        tracker = helper.TapTracker(False, helper.BTN_TOUCH)
        e = helper.InputEvent
        events = [
            e(helper.EV_ABS, helper.ABS_X, 1), e(helper.EV_ABS, helper.ABS_Y, 2),
            e(helper.EV_KEY, helper.BTN_TOUCH, 1), e(helper.EV_SYN, 0, 0),
            e(helper.EV_KEY, helper.BTN_TOUCH, 0), e(helper.EV_ABS, helper.ABS_X, 9), e(helper.EV_SYN, 0, 0),
        ]  # fmt: skip
        self.assertEqual(self.feed_all(tracker, events), [helper.RawPoint(9, 2)])

    def test_PI_21_press_alone_gives_no_point(self):
        tracker = helper.TapTracker(False, helper.BTN_TOUCH)
        self.assertEqual(self.feed_all(tracker, tap_events(helper.RawPoint(1, 2))[:4]), [])

    def test_PI_21_release_without_a_position_gives_no_point(self):
        tracker = helper.TapTracker(False, helper.BTN_TOUCH)
        e = helper.InputEvent
        events = [e(helper.EV_KEY, helper.BTN_TOUCH, 0), e(helper.EV_SYN, 0, 0)]
        self.assertEqual(self.feed_all(tracker, events), [])

    def test_PI_21_ignores_the_other_button_and_autorepeat(self):
        tracker = helper.TapTracker(False, helper.BTN_TOUCH)
        e = helper.InputEvent
        events = [e(helper.EV_ABS, helper.ABS_X, 1), e(helper.EV_ABS, helper.ABS_Y, 2)]
        events += [e(helper.EV_KEY, helper.BTN_LEFT, 0), e(helper.EV_SYN, 0, 0)]
        events += [e(helper.EV_KEY, helper.BTN_TOUCH, 2), e(helper.EV_SYN, 0, 0)]
        self.assertEqual(self.feed_all(tracker, events), [])

    def test_PI_21_absolute_pointer_with_the_left_button(self):
        tracker = helper.TapTracker(False, helper.BTN_LEFT)
        events = tap_events(helper.RawPoint(77, 88), button=helper.BTN_LEFT)
        self.assertEqual(self.feed_all(tracker, events), [helper.RawPoint(77, 88)])

    def test_PI_21_multitouch_axes_and_only_the_first_slot(self):
        tracker = helper.TapTracker(True, helper.BTN_TOUCH)
        e = helper.InputEvent
        events = [
            e(helper.EV_ABS, helper.ABS_MT_SLOT, 0),
            e(helper.EV_ABS, helper.ABS_MT_POSITION_X, 100), e(helper.EV_ABS, helper.ABS_MT_POSITION_Y, 200),
            e(helper.EV_ABS, helper.ABS_MT_SLOT, 1),
            e(helper.EV_ABS, helper.ABS_MT_POSITION_X, 999), e(helper.EV_ABS, helper.ABS_MT_POSITION_Y, 999),
            e(helper.EV_ABS, helper.ABS_X, 5), e(helper.EV_ABS, helper.ABS_Y, 5),
            e(helper.EV_KEY, helper.BTN_TOUCH, 1), e(helper.EV_SYN, 0, 0),
            e(helper.EV_KEY, helper.BTN_TOUCH, 0), e(helper.EV_SYN, 0, 0),
        ]  # fmt: skip
        self.assertEqual(self.feed_all(tracker, events), [helper.RawPoint(100, 200)])

    def test_PI_21_single_touch_device_ignores_multitouch_axes(self):
        tracker = helper.TapTracker(False, helper.BTN_TOUCH)
        e = helper.InputEvent
        events = [e(helper.EV_ABS, helper.ABS_MT_POSITION_X, 4000), e(helper.EV_ABS, helper.ABS_X, 4)]
        events += [e(helper.EV_ABS, helper.ABS_Y, 5)] + tap_events(helper.RawPoint(4, 5))[2:]
        self.assertEqual(self.feed_all(tracker, events), [helper.RawPoint(4, 5)])


class NormaliseTests(unittest.TestCase):
    def test_PI_21_range_ends_map_to_zero_and_one(self):
        self.assertEqual(helper.normalise(helper.RawPoint(184, 3932), RANGE, RANGE), (0.0, 1.0))
        self.assertEqual(helper.normalise(helper.RawPoint(3932, 184), RANGE, RANGE), (1.0, 0.0))

    def test_PI_21_the_middle_of_the_range_is_one_half(self):
        self.assertEqual(helper.normalise(helper.RawPoint(2058, 2058), RANGE, RANGE), (0.5, 0.5))

    def test_PI_21_values_beyond_the_range_are_not_clipped(self):
        x, y = helper.normalise(helper.RawPoint(183, 3933), RANGE, RANGE)
        self.assertLess(x, 0.0)
        self.assertGreater(y, 1.0)

    def test_PI_21_an_empty_range_is_refused(self):
        with self.assertRaises(helper.CalibrationError):
            helper.normalise(helper.RawPoint(1, 1), helper.AbsRange(5, 5), RANGE)
        with self.assertRaises(helper.CalibrationError):
            helper.normalise(helper.RawPoint(1, 1), RANGE, helper.AbsRange(9, 3))


class TargetTests(unittest.TestCase):
    def test_PI_21_nine_targets_at_five_fifty_ninety_five_percent_in_row_order(self):
        self.assertEqual(len(helper.TARGETS), 9)
        self.assertEqual(
            helper.TARGETS,
            (
                (0.05, 0.05), (0.5, 0.05), (0.95, 0.05),
                (0.05, 0.5), (0.5, 0.5), (0.95, 0.5),
                (0.05, 0.95), (0.5, 0.95), (0.95, 0.95),
            ),
        )  # fmt: skip


class FitTests(unittest.TestCase):
    def fit(self, taps, device=None):
        return helper.fit_taps(taps, device or make_device())

    def test_PI_21_mirrored_x_axis_with_range_184_3932_gives_a_near_minus_1_24(self):
        result = self.fit(synthetic_taps())
        a, b, c, d, e, f = result.matrix
        self.assertAlmostEqual(a, -1.24, delta=0.01)
        self.assertAlmostEqual(b, 0.0, delta=0.01)
        self.assertAlmostEqual(c, 1.1, delta=0.01)
        self.assertAlmostEqual(d, 0.0, delta=0.01)
        self.assertAlmostEqual(e, 1 / 0.9, delta=0.01)
        self.assertAlmostEqual(f, -0.05 / 0.9, delta=0.01)

    def test_PI_21_the_residuals_of_a_clean_run_are_near_zero(self):
        result = self.fit(synthetic_taps())
        self.assertEqual(len(result.residuals), 9)
        self.assertLess(result.max_percent, 0.1)
        self.assertLess(result.rms_percent, 0.1)

    def test_PI_21_the_fit_maps_every_tap_onto_its_target(self):
        result = self.fit(synthetic_taps())
        for tap, target in zip(synthetic_taps(), helper.TARGETS):
            x, y = helper.apply_matrix(result.matrix, helper.normalise(tap, RANGE, RANGE))
            self.assertAlmostEqual(x, target[0], delta=0.002)
            self.assertAlmostEqual(y, target[1], delta=0.002)

    def test_PI_21_an_exact_identity_run_gives_the_identity_matrix(self):
        taps = [helper.RawPoint(round(184 + x * 3748), round(184 + y * 3748)) for x, y in helper.TARGETS]
        matrix = self.fit(taps).matrix
        for got, expected in zip(matrix, (1, 0, 0, 0, 1, 0)):
            self.assertAlmostEqual(got, expected, delta=0.002)

    def test_PI_21_swapped_axes_are_found(self):
        taps = [helper.RawPoint(round(184 + y * 3748), round(184 + x * 3748)) for x, y in helper.TARGETS]
        matrix = self.fit(taps).matrix
        for got, expected in zip(matrix, (0, 1, 0, 1, 0, 0)):
            self.assertAlmostEqual(got, expected, delta=0.002)

    def test_PI_21_noise_gives_a_small_nonzero_residual(self):
        taps = synthetic_taps()
        taps[4] = helper.RawPoint(taps[4].x + 40, taps[4].y - 40)  # about 1 % of the range
        result = self.fit(taps)
        self.assertGreater(result.max_percent, 0.1)
        self.assertLess(result.max_percent, 5.0)
        self.assertEqual(helper.fit_problems(result), [])

    def test_PI_21_all_taps_in_one_place_cannot_be_fitted(self):
        with self.assertRaises(helper.CalibrationError) as caught:
            self.fit([helper.RawPoint(1000, 1000)] * 9)
        self.assertIn("do not span the screen", str(caught.exception))

    def test_PI_21_taps_on_one_line_cannot_be_fitted(self):
        with self.assertRaises(helper.CalibrationError):
            self.fit([helper.RawPoint(500 + 300 * i, 500 + 300 * i) for i in range(9)])

    def test_PI_21_fewer_or_more_than_nine_points_are_refused(self):
        for count in (0, 8, 10):
            with self.assertRaises(helper.CalibrationError):
                self.fit(synthetic_taps()[:count] if count < 9 else synthetic_taps() + [helper.RawPoint(1, 1)])

    def test_PI_21_residuals_in_percent_of_the_width_and_of_the_height(self):
        matrix = (1.0, 0.0, 0.02, 0.0, 1.0, -0.01, )
        raw = list(helper.TARGETS)
        result = helper.evaluate(matrix, raw)
        for residual in result.residuals:
            self.assertAlmostEqual(residual.dx, 0.02)
            self.assertAlmostEqual(residual.dy, -0.01)
        self.assertAlmostEqual(result.max_percent, 2.0)
        self.assertAlmostEqual(result.rms_percent, (0.02**2 + 0.01**2) ** 0.5 * 100)


class TextTests(unittest.TestCase):
    def test_PI_21_matrix_has_five_decimals_and_single_spaces(self):
        self.assertEqual(helper.matrix_text((-1.24, 0.0, 1.1, 0.0, 1.11111111, -0.05555555)), "-1.24000 0.00000 1.10000 0.00000 1.11111 -0.05556")

    def test_PI_21_no_minus_sign_on_a_zero(self):
        self.assertEqual(helper.format_number(-0.000001), "0.00000")
        self.assertEqual(helper.format_number(-0.000006), "-0.00001")
        self.assertEqual(helper.format_number(0.0), "0.00000")

    def test_PI_21_a_residual_that_rounds_to_zero_has_no_minus_sign(self):
        self.assertEqual(helper.fixed(-0.001, 2), "0.00")
        self.assertEqual(helper.fixed(-0.04, 1, signed=True), "0.0")
        self.assertEqual(helper.fixed(0.04, 1, signed=True), "0.0")
        self.assertEqual(helper.fixed(-0.06, 1, signed=True), "-0.1")
        self.assertEqual(helper.fixed(0.06, 1, signed=True), "+0.1")
        self.assertEqual(helper.percent(-0.000001), "  0.00 %")
        result = helper.fit_taps(synthetic_taps(), make_device())
        text = "\n".join(helper.result_lines(result, (1920, 1080)))
        self.assertNotIn("-0.00", text)
        self.assertNotIn("-0.0 px", text)

    def test_PI_21_the_local_env_lines_pass_the_rule_of_the_build(self):
        result = helper.fit_taps(synthetic_taps(), make_device())
        device_line, matrix_line = helper.local_env_lines("1234:abcd", result.matrix)
        self.assertEqual(device_line, "TOUCH_CALIBRATION_DEVICE=1234:abcd")
        self.assertTrue(matrix_line.startswith("TOUCH_CALIBRATION_MATRIX="))
        self.assertRegex(device_line.split("=", 1)[1], DEVICE_VALUE)
        self.assertRegex(matrix_line.split("=", 1)[1], MATRIX_VALUE)
        for number in matrix_line.split("=", 1)[1].split(" "):
            self.assertLessEqual(abs(float(number)), 10)
        target = os.environ.get("CALIBRATE_LOCAL_ENV_OUT")
        if target:  # the static suite feeds these lines to build.sh --check
            Path(target).write_text(device_line + "\n" + matrix_line + "\n", encoding="utf-8")

    def test_PI_21_the_report_has_matrix_residuals_largest_and_rms(self):
        result = helper.fit_taps(synthetic_taps(), make_device())
        text = "\n".join(helper.result_lines(result, None))
        self.assertRegex(text, r"Calibration matrix: -1\.2[34]")
        self.assertEqual(len(re.findall(r"^  [1-9]  target", text, re.M)), 9)
        self.assertIn("Largest residual 0.0", text)
        self.assertIn("rms 0.0", text)
        self.assertNotIn(" px", text)

    def test_PI_21_the_report_has_pixels_when_the_display_size_is_known(self):
        result = helper.fit_taps(synthetic_taps(), make_device())
        text = "\n".join(helper.result_lines(result, (1920, 1080)))
        self.assertIn("px)", text)
        self.assertIn("display mode 1920x1080", text)


class CollectTests(Case):
    def collect(self, batches, timeout=60, clock=None):
        clock = clock or FakeClock()
        source = FakeSource(clock, batches)
        tracker = helper.TapTracker(False, helper.BTN_TOUCH)
        seen, dropped = [], []
        points = helper.collect_taps(
            source, tracker, clock, 0.0, timeout, 4.0, lambda n, p: seen.append((n, p)), lambda: dropped.append(1)
        )
        return points, seen, dropped

    def test_PI_21_nine_taps_in_order(self):
        batches = [tap_events(point) for point in synthetic_taps()]
        points, seen, dropped = self.collect(batches)
        self.assertEqual(points, synthetic_taps())
        self.assertEqual([n for n, _ in seen], list(range(1, 10)))
        self.assertEqual(dropped, [])

    def test_PI_21_fewer_than_nine_taps_before_the_timeout_gives_no_fit(self):
        batches = [tap_events(point) for point in synthetic_taps()[:4]]
        with self.assertRaises(helper.TapTimeout) as caught:
            self.collect(batches, timeout=30)
        self.assertEqual(caught.exception.taps, 4)
        self.assertIn("timeout after 30 s with 4 of 9 taps; no matrix computed", str(caught.exception))

    def test_PI_21_no_taps_at_all_times_out_with_zero(self):
        with self.assertRaises(helper.TapTimeout) as caught:
            self.collect([], timeout=5)
        self.assertEqual(caught.exception.taps, 0)

    def test_PI_21_a_tap_in_the_first_seconds_is_dropped(self):
        clock = FakeClock()
        early = tap_events(helper.RawPoint(1, 1))
        batches = [early] + [[]] * 20 + [tap_events(point) for point in synthetic_taps()]
        source = FakeSource(clock, batches, idle_polls=0)
        dropped = []
        points = helper.collect_taps(
            source,
            helper.TapTracker(False, helper.BTN_TOUCH),
            clock,
            0.0,
            60,
            4.0,
            lambda number, point: None,
            lambda: dropped.append(1),
        )
        # The first tap came 0.25 s after the start, before the page could be on the display.
        self.assertEqual(dropped, [1])
        self.assertEqual(points, synthetic_taps())

    def test_PI_21_the_run_ends_at_the_ninth_tap_even_if_more_events_follow(self):
        batches = [[e for point in synthetic_taps() + [helper.RawPoint(5, 5)] for e in tap_events(point)]]
        points, seen, _ = self.collect(batches)
        self.assertEqual(len(points), 9)
        self.assertEqual(len(seen), 9)


if __name__ == "__main__":
    unittest.main()
