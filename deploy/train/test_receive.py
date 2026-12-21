"""Run with python3 -m unittest discover -s deploy/train on the deployment host."""
import io
import json
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch
import zipfile

from cryptography.hazmat.backends import default_backend
from cryptography.hazmat.primitives.asymmetric import rsa
import jwt

import receive


class PreviewTests(unittest.TestCase):
    def test_only_branch_push_can_publish_its_signed_package(self):
        key = rsa.generate_private_key(public_exponent=65537, key_size=2048, backend=default_backend())
        public = json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(key.public_key()))
        public.update(kid="test", alg="RS256", use="sig")
        now = int(time.time())
        claims = dict(iss=receive.ISSUER, aud="urn:digital-study:train:archive",
                      iat=now, nbf=now - 5, exp=now + 60,
                      repository=receive.REPO, repository_id="1348285450",
                      repository_owner_id="294426707", runner_environment="github-hosted",
                      workflow_ref=receive.REPO + "/.github/workflows/train.yml@" + receive.REF,
                      event_name="push", ref=receive.REF, sha="f" * 40, workflow_sha="f" * 40,
                      run_number="2", run_attempt="1")

        def verify(**overrides):
            jwks = io.BytesIO(json.dumps({"keys": [public]}).encode())
            token = jwt.encode(dict(claims, **overrides), key, algorithm="RS256", headers={"kid": "test"})
            with patch("urllib.request.urlopen", return_value=jwks):
                return receive.verify(token, "archive")

        self.assertEqual(verify(), "2-1-" + claims["sha"])
        for invalid in (dict(ref="refs/heads/main"), dict(repository_id="0"), dict(exp=now - 1),
                        dict(event_name="pull_request"), dict(workflow_ref="other"), dict(aud="other")):
            with self.subTest(invalid=invalid), self.assertRaises((ValueError, jwt.InvalidTokenError)):
                verify(**invalid)

    def test_archive_paths_and_assets(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "assets").mkdir()
            for bad_name in ("../outside", "assets/../../outside", "server.php", "assets/.env"):
                with self.assertRaises(ValueError):
                    receive.unpack(package(bad_name), root)
            with self.assertRaises(ValueError):
                receive.unpack(package("assets/broken.js"), root)
            receive.unpack(package("assets/silvermere.glb"), root)

    @unittest.skipUnless(hasattr(receive.os, "getuid"), "POSIX release lock")
    def test_atomic_publication(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for number in range(1, 8):
                receive.publish(root, str(number) + "-1-" + "a" * 40, package(), "digest")
            current = (root / "current").resolve()
            self.assertTrue((current / "index.html").is_file())
            self.assertEqual(len(list((root / "releases").iterdir())), 5)
            for number, archive in [(2, package()), (8, package("assets/missing.js"))]:
                with self.assertRaises(ValueError):
                    receive.publish(root, str(number) + "-1-" + "a" * 40, archive, "digest")
                self.assertEqual((root / "current").resolve(), current)


def package(name="assets/test.js"):
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w") as archive:
        archive.writestr(name, "console.log(42)")
        archive.writestr("index.html", '<script src="/train/assets/test.js"></script>')
    return output.getvalue()
