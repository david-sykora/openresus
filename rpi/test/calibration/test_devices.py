"""PI-19: choosing the input device (the only candidate, a named one, none, several), the USB ids that
udev would match, and the display size."""

import os
import unittest

from support import Case, helper, make_device


class ChoiceTests(Case):
    def test_PI_19_the_only_candidate_is_used_without_device(self):
        host = self.make_host(device=make_device(node="/dev/input/event3"))
        self.assertEqual(helper.choose_device(host, None).node, "/dev/input/event3")

    def test_PI_19_no_candidate_stops_with_a_message(self):
        host = self.make_host()
        host.list_devices = lambda _paths: []
        with self.assertRaises(helper.CalibrationError) as caught:
            helper.choose_device(host, None)
        self.assertEqual(caught.exception.exit_code, 2)
        self.assertIn("no input device with absolute X and Y axes", str(caught.exception))
        self.assertIn("--device /dev/input/eventN", str(caught.exception))

    def test_PI_19_several_candidates_are_listed_with_name_node_and_usb_ids(self):
        host = self.make_host(
            device=make_device(node="/dev/input/event3", name="First panel", usb_id="1111:2222"),
            others=[make_device(node="/dev/input/event9", name="Second pad", usb_id=None)],
        )
        with self.assertRaises(helper.CalibrationError) as caught:
            helper.choose_device(host, None)
        text = str(caught.exception)
        self.assertEqual(caught.exception.exit_code, 2)
        self.assertIn("/dev/input/event3  USB 1111:2222  First panel", text)
        self.assertIn("/dev/input/event9  USB none  Second pad", text)

    def test_PI_19_device_option_picks_one_of_several(self):
        host = self.make_host(
            device=make_device(node="/dev/input/event3"), others=[make_device(node="/dev/input/event9")]
        )
        self.assertEqual(helper.choose_device(host, "/dev/input/event9").node, "/dev/input/event9")

    def test_PI_19_device_option_must_be_an_event_node(self):
        host = self.make_host()
        for bad in ("/etc/passwd", "/dev/input/mouse0", "/dev/input/event", "event3", "/dev/input/event3/../x"):
            with self.assertRaises(helper.CalibrationError, msg=bad) as caught:
                helper.choose_device(host, bad)
            self.assertEqual(caught.exception.exit_code, 2)

    def test_PI_19_device_option_that_is_not_a_touch_device_is_refused(self):
        host = self.make_host(device=make_device(node="/dev/input/event3"))
        with self.assertRaises(helper.CalibrationError) as caught:
            helper.choose_device(host, "/dev/input/event12")
        self.assertIn("is not an input device with absolute X and Y axes", str(caught.exception))

    def test_PI_19_a_link_to_an_event_node_is_followed(self):
        link = self.root / "by-id-link"
        os.symlink("/dev/input/event3", link)
        host = self.make_host(device=make_device(node="/dev/input/event3"))
        self.assertEqual(helper.choose_device(host, str(link)).node, "/dev/input/event3")

    def test_PI_19_describe_names_node_usb_ids_and_name(self):
        self.assertEqual(
            helper.describe(make_device(node="/dev/input/event5", name="Panel")), "/dev/input/event5  USB 1234:abcd  Panel"
        )


class UsbIdTests(Case):
    def make_sysfs(self, usb=True, vendor="1234", product="ABCD"):
        usb_device = self.root / "sys/devices/pci/usb1/1-1"
        interface = usb_device / "1-1:1.0"
        input_dir = interface / "input/input5"
        (input_dir / "event7").mkdir(parents=True)
        if usb:
            (usb_device / "idVendor").write_text(vendor + "\n")
            (usb_device / "idProduct").write_text(product + "\n")
        (self.root / "sys/class/input").mkdir(parents=True)
        os.symlink(input_dir / "event7", self.root / "sys/class/input/event7")
        os.symlink(input_dir, input_dir / "event7" / "device")  # event7/device is the input device

    def test_PI_19_usb_ids_come_from_the_ancestor_like_udev_attrs(self):
        self.make_sysfs()
        self.assertEqual(helper.usb_id_of(self.paths, "event7"), "1234:abcd")

    def test_PI_19_a_device_without_a_usb_ancestor_has_no_ids(self):
        self.make_sysfs(usb=False)
        self.assertIsNone(helper.usb_id_of(self.paths, "event7"))

    def test_PI_19_malformed_ids_are_not_used(self):
        for vendor, product in (("12", "abcd"), ("12345", "abcd"), ("zzzz", "abcd"), ("1234", "")):
            self.setUp()
            self.make_sysfs(vendor=vendor, product=product)
            self.assertIsNone(helper.usb_id_of(self.paths, "event7"), (vendor, product))

    def test_PI_19_an_unknown_node_has_no_ids(self):
        self.assertIsNone(helper.usb_id_of(self.paths, "event99"))


class DisplayTests(Case):
    def connector(self, name, status, modes):
        folder = self.paths.sys_drm / name
        folder.mkdir(parents=True)
        (folder / "status").write_text(status + "\n")
        (folder / "modes").write_text(modes)

    def test_PI_21_display_size_is_the_first_mode_of_the_connected_output(self):
        self.connector("card0-HDMI-A-1", "disconnected", "")
        self.connector("card0-HDMI-A-2", "connected", "1920x1080\n1280x720\n")
        self.assertEqual(helper.display_size(self.paths), (1920, 1080))

    def test_PI_21_display_size_is_unknown_without_a_connected_output(self):
        self.connector("card0-HDMI-A-1", "disconnected", "1920x1080\n")
        self.assertIsNone(helper.display_size(self.paths))
        self.setUp()
        self.assertIsNone(helper.display_size(self.paths))

    def test_PI_21_display_size_ignores_an_unreadable_mode_list(self):
        self.connector("card0-DSI-1", "connected", "")
        self.assertIsNone(helper.display_size(self.paths))
        self.connector("card0-eDP-1", "connected", "not a mode\n")
        self.assertIsNone(helper.display_size(self.paths))


class ProbeTests(Case):
    def test_PI_19_a_node_that_cannot_be_opened_is_not_a_candidate(self):
        self.assertIsNone(helper.probe_device(self.paths, str(self.root / "missing")))

    def test_PI_19_a_node_that_is_not_an_evdev_device_is_not_a_candidate(self):
        self.assertIsNone(helper.probe_device(self.paths, "/dev/null"))

    def test_PI_19_no_event_nodes_no_candidates(self):
        self.paths.dev_input.mkdir(parents=True)
        (self.paths.dev_input / "mice").write_text("")
        self.assertEqual(helper.list_devices(self.paths), [])

    def test_PI_19_event_nodes_are_probed_in_numeric_order(self):
        self.paths.dev_input.mkdir(parents=True)
        probed = []
        for number in (10, 2, 1):
            (self.paths.dev_input / f"event{number}").write_text("")
        original = helper.probe_device
        helper.probe_device = lambda paths, node: probed.append(node) or None
        try:
            helper.list_devices(self.paths)
        finally:
            helper.probe_device = original
        self.assertEqual([node.rsplit("event", 1)[1] for node in probed], ["1", "2", "10"])


class BitTests(unittest.TestCase):
    def test_PI_19_bit_masks_are_read_like_evdev(self):
        bits = bytes([0b00000101, 0b10000000])
        self.assertTrue(helper.has_bit(bits, 0))
        self.assertFalse(helper.has_bit(bits, 1))
        self.assertTrue(helper.has_bit(bits, 2))
        self.assertTrue(helper.has_bit(bits, 15))
        self.assertFalse(helper.has_bit(bits, 16))

    def test_PI_19_ioctl_request_numbers_are_the_ones_of_linux_input_h(self):
        # EVIOCGABS(ABS_X) = _IOR('E', 0x40, struct input_absinfo[24 bytes]); EVIOCGNAME(256) = _IOR('E', 0x06, 256)
        self.assertEqual(helper.ioc_read(0x40, 24), 0x80184540)
        self.assertEqual(helper.ioc_read(0x06, 256), 0x81004506)
        self.assertEqual(helper.ioc_read(0x20 + 3, 8), 0x80084523)


if __name__ == "__main__":
    unittest.main()
