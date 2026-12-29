"""Testy serwera HTTP: biała lista plików, ochrona ścieżek i rzeczywiste żądania na porcie dynamicznym."""
from __future__ import annotations

import http.client
import ipaddress
import os
import re
import socket
import sys
import tempfile
import threading
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import server  # noqa: E402


def ip(*octets: int) -> str:
    """Składa adres z oktetów, aby nie zapisywać literalnych adresów w repozytorium."""
    return ".".join(str(o) for o in octets)


def fake_info(address: str):
    return (socket.AF_INET, socket.SOCK_STREAM, 6, "", (address, 0))


class SafeResolveTests(unittest.TestCase):
    def test_root_maps_to_index_in_repository_root(self):
        path = server.safe_resolve("/")
        self.assertIsNotNone(path)
        self.assertEqual(path, os.path.join(server.ROOT, "index.html"))

    def test_whitelisted_files(self):
        for url in (
            "/index.html",
            "/assets/app.js",
            "/assets/styles.css",
            "/engine/questions.js",
            "/engine/audit.js",
            "/engine/report.js",
            "/LICENSE",
            "/README.md",
        ):
            self.assertIsNotNone(server.safe_resolve(url), url)

    def test_query_and_fragment_ignored(self):
        self.assertIsNotNone(server.safe_resolve("/engine/audit.js?x=1#a"))

    def test_not_whitelisted_files_rejected(self):
        for url in ("/server.py", "/tests/test_server.py", "/tests/audit.test.js", "/.gitignore", "/assets/", "/assets", "/engine/", "/docs/"):
            self.assertIsNone(server.safe_resolve(url), url)

    def test_traversal_rejected(self):
        for url in (
            "/../etc/passwd",
            "/assets/../server.py",
            "/assets/../../etc/passwd",
            "/%2e%2e/etc/passwd",
            "/assets/%2e%2e/server.py",
            "/assets/..%2fserver.py",
            "//etc/passwd",
            "/assets//app.js",
            "/./index.html",
            "/assets/./app.js",
            "/assets\\app.js",
            "/assets/app.js%00.png",
            "assets/app.js",
            "",
        ):
            self.assertIsNone(server.safe_resolve(url), url)

    def test_hidden_files_rejected(self):
        for url in ("/.git/HEAD", "/.git/config", "/.env", "/assets/.hidden", "/.gitignore"):
            self.assertIsNone(server.safe_resolve(url), url)

    def test_symlink_files_rejected(self):
        with tempfile.TemporaryDirectory() as outside, tempfile.TemporaryDirectory() as root:
            secret = os.path.join(outside, "secret.txt")
            with open(secret, "w", encoding="utf-8") as handle:
                handle.write("tajne")
            os.makedirs(os.path.join(root, "assets"))
            link = os.path.join(root, "assets", "app.js")
            try:
                os.symlink(secret, link)
            except (OSError, NotImplementedError):
                self.skipTest("system plików nie obsługuje dowiązań symbolicznych")
            self.assertIsNone(server.safe_resolve("/assets/app.js", root))

    def test_symlinked_directory_rejected(self):
        with tempfile.TemporaryDirectory() as outside, tempfile.TemporaryDirectory() as root:
            with open(os.path.join(outside, "app.js"), "w", encoding="utf-8") as handle:
                handle.write("//")
            try:
                os.symlink(outside, os.path.join(root, "assets"))
            except (OSError, NotImplementedError):
                self.skipTest("system plików nie obsługuje dowiązań symbolicznych")
            self.assertIsNone(server.safe_resolve("/assets/app.js", root))

    def test_regular_file_in_custom_root_served(self):
        with tempfile.TemporaryDirectory() as root:
            with open(os.path.join(root, "index.html"), "w", encoding="utf-8") as handle:
                handle.write("<html></html>")
            self.assertEqual(server.safe_resolve("/", root), os.path.join(root, "index.html"))

    def test_missing_whitelisted_file_is_none(self):
        with tempfile.TemporaryDirectory() as root:
            self.assertIsNone(server.safe_resolve("/index.html", root))


class LoopbackTests(unittest.TestCase):
    def test_default_port_and_host(self):
        self.assertEqual(server.DEFAULT_PORT, 8794)
        self.assertEqual(server.DEFAULT_HOST, "localhost")

    def test_localhost_resolves_to_loopback(self):
        address = server.resolve_loopback("localhost", 0)
        parsed = ipaddress.ip_address(address)
        self.assertTrue(parsed.is_loopback)
        self.assertFalse(parsed.is_unspecified)

    def test_non_loopback_host_refused(self):
        fake = [fake_info(ip(192, 0, 2, 1))]
        with mock.patch.object(server.socket, "getaddrinfo", return_value=fake):
            with self.assertRaises(ValueError) as ctx:
                server.resolve_loopback("przyklad.test", 0)
        self.assertIn("pętli zwrotnej", str(ctx.exception))

    def test_unspecified_address_refused(self):
        fake = [fake_info(ip(0, 0, 0, 0))]
        with mock.patch.object(server.socket, "getaddrinfo", return_value=fake):
            with self.assertRaises(ValueError):
                server.resolve_loopback("przyklad.test", 0)

    def test_bound_address_is_loopback_only(self):
        httpd = server.create_server("localhost", 0)
        try:
            parsed = ipaddress.ip_address(httpd.server_address[0])
            self.assertTrue(parsed.is_loopback)
            self.assertFalse(parsed.is_unspecified)
        finally:
            httpd.server_close()


class HttpServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.httpd = server.create_server("localhost", 0)
        cls.host, cls.port = cls.httpd.server_address[0], cls.httpd.server_address[1]
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.thread.join(timeout=5)
        cls.httpd.server_close()

    def request(self, method: str, path: str):
        conn = http.client.HTTPConnection(self.host, self.port, timeout=5)
        try:
            conn.request(method, path)
            resp = conn.getresponse()
            body = resp.read()
            return resp.status, {k.lower(): v for k, v in resp.getheaders()}, body
        finally:
            conn.close()

    def test_port_is_dynamic(self):
        self.assertNotEqual(self.port, 0)
        self.assertNotEqual(self.port, server.DEFAULT_PORT)

    def test_root_returns_index_from_repository_root(self):
        status, headers, body = self.request("GET", "/")
        self.assertEqual(status, 200)
        self.assertIn("text/html", headers["content-type"])
        self.assertIn("charset=utf-8", headers["content-type"])
        with open(os.path.join(server.ROOT, "index.html"), "rb") as handle:
            self.assertEqual(body, handle.read())
        self.assertEqual(int(headers["content-length"]), len(body))

    def test_relative_resources_from_index_are_served(self):
        _, _, body = self.request("GET", "/")
        html = body.decode("utf-8")
        refs = re.findall(r'(?:src|href)="(\./[^"]+)"', html)
        self.assertGreaterEqual(len(refs), 5)
        for ref in refs:
            status, _, data = self.request("GET", "/" + ref[2:])
            self.assertEqual(status, 200, ref)
            self.assertGreater(len(data), 10, ref)

    def test_mime_types(self):
        expected = {
            "/assets/styles.css": "text/css",
            "/assets/app.js": "application/javascript",
            "/engine/audit.js": "application/javascript",
            "/index.html": "text/html",
        }
        for path, mime in expected.items():
            status, headers, _ = self.request("GET", path)
            self.assertEqual(status, 200, path)
            self.assertIn(mime, headers["content-type"], path)

    def test_security_headers(self):
        _, headers, _ = self.request("GET", "/assets/app.js")
        self.assertEqual(headers["x-content-type-options"], "nosniff")
        self.assertIn("default-src 'self'", headers["content-security-policy"])

    def test_head_has_no_body(self):
        status, headers, body = self.request("HEAD", "/")
        self.assertEqual(status, 200)
        self.assertEqual(body, b"")
        self.assertGreater(int(headers["content-length"]), 0)

    def test_forbidden_paths_return_404(self):
        for path in ("/.git/HEAD", "/server.py", "/tests/test_server.py", "/assets/", "/engine/", "/docs/", "/.gitignore"):
            status, _, body = self.request("GET", path)
            self.assertEqual(status, 404, path)
            self.assertNotIn(b"Index of", body)

    def test_raw_traversal_requests_return_404(self):
        for path in (
            "/../server.py",
            "/assets/../server.py",
            "/%2e%2e/%2e%2e/etc/passwd",
            "/assets/..%2f..%2fserver.py",
            "//etc/passwd",
            "/..%5cserver.py",
        ):
            status, _, body = self.request("GET", path)
            self.assertEqual(status, 404, path)
            self.assertNotIn(b"root:", body)

    def test_write_methods_not_allowed(self):
        for method in ("POST", "PUT", "DELETE", "PATCH"):
            status, headers, _ = self.request(method, "/")
            self.assertEqual(status, 405, method)
            self.assertEqual(headers.get("allow"), "GET, HEAD")

    def test_missing_screenshot_is_404_not_error(self):
        status, _, _ = self.request("GET", "/docs/screenshot-demo.png")
        self.assertIn(status, (200, 404))


if __name__ == "__main__":
    unittest.main()
