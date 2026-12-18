"""Shared helpers of the unit tests of openresus-calibrate-touch (PI-18 to PI-23): loads the helper,
builds synthetic devices, taps and a fake host. Standard library only. Environment variables let the
static suite run the same tests against the files of an image (the helper as installed there):
CALIBRATE_HELPER, CALIBRATE_PAGE, CALIBRATE_TEMPLATE, CALIBRATE_KIOSK_UNIT."""

import importlib.machinery
import importlib.util
import io
import os
import struct
import sys
import tempfile
import unittest
from pathlib import Path

# The tests leave no __pycache__ next to the helper or the tests (the tree must stay clean).
sys.dont_write_bytecode = True

RPI = Path(__file__).resolve().parents[2]
HELPER_PATH = Path(os.environ.get("CALIBRATE_HELPER", RPI / "files/calibrate/openresus-calibrate-touch"))
PAGE_PATH = Path(os.environ.get("CALIBRATE_PAGE", RPI / "files/calibrate/target.html"))
TEMPLATE_PATH = Path(
    os.environ.get("CALIBRATE_TEMPLATE", RPI / "files/udev/99-openresus-touch-calibration.rules.template")
)
KIOSK_UNIT_PATH = Path(os.environ.get("CALIBRATE_KIOSK_UNIT", RPI / "files/systemd/kiosk.service"))


def load_helper():
    """Imports the helper script (it has no .py suffix)."""
    loader = importlib.machinery.SourceFileLoader("openresus_calibrate_touch", str(HELPER_PATH))
    spec = importlib.util.spec_from_loader(loader.name, loader)
    module = importlib.util.module_from_spec(spec)
    sys.modules[loader.name] = module  # dataclasses look the module up by name
    loader.exec_module(module)
    return module


helper = load_helper()

# A made-up device: the range of the handover (184..3932) with a mirrored X axis. The sensor covers
# the display with a margin, so the matrix is x' = -1.24 x + 1.1 and y' = 1.1111 y - 0.0556.
RANGE = helper.AbsRange(184, 3932)
USB_ID = "1234:abcd"
NODE = "/dev/input/event7"


def make_device(usb_id=USB_ID, node=NODE, multitouch=False, name="Test touch panel", button=None):
    return helper.InputDevice(
        node=node,
        name=name,
        usb_id=usb_id,
        use_multitouch=multitouch,
        button=helper.BTN_TOUCH if button is None else button,
        range_x=RANGE,
        range_y=RANGE,
    )


def raw_for_target(target):
    """The raw point that a sensor with the mirrored X axis reports for a tap on the target."""
    rx = (1.1 - target[0]) / 1.24
    ry = (target[1] * 0.9) + 0.05
    span = RANGE.maximum - RANGE.minimum
    return helper.RawPoint(round(RANGE.minimum + rx * span), round(RANGE.minimum + ry * span))


def synthetic_taps():
    return [raw_for_target(target) for target in helper.TARGETS]


def tap_events(point, multitouch=False, button=None):
    """The events of one tap: position, button down, report, button up, report."""
    code = helper.BTN_TOUCH if button is None else button
    code_x, code_y = (
        (helper.ABS_MT_POSITION_X, helper.ABS_MT_POSITION_Y) if multitouch else (helper.ABS_X, helper.ABS_Y)
    )
    event = helper.InputEvent
    return [
        event(helper.EV_ABS, code_x, point.x),
        event(helper.EV_ABS, code_y, point.y),
        event(helper.EV_KEY, code, 1),
        event(helper.EV_SYN, helper.SYN_REPORT, 0),
        event(helper.EV_KEY, code, 0),
        event(helper.EV_SYN, helper.SYN_REPORT, 0),
    ]


def event_bytes(events):
    return b"".join(
        struct.pack(helper.EVENT_FORMAT, 1, 2, event.kind, event.code, event.value) for event in events
    )


class FakeClock:
    """A clock that only moves when the fake event source waits."""

    def __init__(self):
        self.now = 0.0

    def __call__(self):
        return self.now


class FakeSource:
    """Returns one prepared batch per read; time passes by the poll time. With no batch left it waits."""

    def __init__(self, clock, batches, idle_polls=40):
        self.clock = clock
        self.batches = [[] for _ in range(idle_polls)] + list(batches)
        self.closed = False

    def read(self, timeout):
        if self.batches:
            self.clock.now += min(timeout, 0.25)
            return self.batches.pop(0)
        self.clock.now += timeout
        return []

    def close(self):
        self.closed = True


class FakeRunner:
    """Records the commands; fails the ones whose text contains one of the given words."""

    def __init__(self, failing=()):
        self.commands = []
        self.failing = failing

    def __call__(self, arguments):
        self.commands.append(list(arguments))
        text = " ".join(arguments)
        if any(word in text for word in self.failing):
            raise helper.CalibrationError(f"{text} exited with 1: simulated")


class Case(unittest.TestCase):
    """A test case with a temporary directory that holds the files the helper reads and writes."""

    def setUp(self):
        self._directory = tempfile.TemporaryDirectory()
        self.addCleanup(self._directory.cleanup)
        self.root = Path(self._directory.name)
        self.paths = helper.Paths(
            kiosk_unit=KIOSK_UNIT_PATH,
            dropin_dir=self.root / "run/kiosk.service.d",
            page=PAGE_PATH,
            template=TEMPLATE_PATH,
            rule=self.root / "etc/udev/rules.d/99-openresus-touch-calibration.rules",
            dev_input=self.root / "dev/input",
            sys_input=self.root / "sys/class/input",
            sys_drm=self.root / "sys/class/drm",
        )

    def make_host(self, taps=None, device=None, runner=None, euid=0, batches=None, size=(1920, 1080), others=()):
        """A host with a fake clock, a fake event source and a fake runner."""
        clock = FakeClock()
        device = device or make_device()
        events = batches
        if events is None:
            events = [tap_events(point, device.use_multitouch, device.button) for point in (taps or [])]
        self.source = FakeSource(clock, events)
        self.runner = runner or FakeRunner()
        self.out = io.StringIO()
        self.err = io.StringIO()
        candidates = [device, *others]
        return helper.Host(
            paths=self.paths,
            euid=euid,
            clock=clock,
            run=self.runner,
            list_devices=lambda _paths: candidates,
            probe_device=lambda _paths, node: next((c for c in candidates if c.node == node), None),
            open_events=lambda _device: self.source,
            display_size=lambda _paths: size,
            out=self.out,
            err=self.err,
        )
