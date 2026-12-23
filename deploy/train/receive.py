"""Forced SSH command for /train/ only. Installed manually, never from a push."""

from datetime import datetime
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shutil
import signal
import sys
import tempfile
import urllib.request
import zipfile

import jwt
from jwt.algorithms import RSAAlgorithm

ROOT = Path("/opt/1panel/apps/openresty/openresty/www/train")
REPO = "godblessmezyan-art/Digital-Study"
REF = "refs/heads/codex/train"
ISSUER = "https://token.actions.githubusercontent.com"
MAX_BYTES = 64 * 1024 * 1024
ASSET = r"assets/[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:js|css|webp|png|jpg|svg|woff2|avif|glb|mp3|ogg)"
RELEASE = r"[0-9]+-[0-9]+-[0-9a-f]{40}"


def verify(token, digest):
    header = jwt.get_unverified_header(token)
    if header.get("alg") != "RS256":
        raise ValueError("Unsupported algorithm")
    with urllib.request.urlopen(ISSUER + "/.well-known/jwks", timeout=15) as response:
        jwk, = (k for k in json.load(response)["keys"]
                if k["kid"] == header["kid"] and k["alg"] == "RS256" and k["use"] == "sig")
    claims = jwt.decode(token, RSAAlgorithm.from_jwk(json.dumps(jwk)),
                        algorithms=["RS256"], issuer=ISSUER,
                        audience="urn:digital-study:train:" + digest)
    required = {
        "repository": REPO, "repository_id": "1348285450", "repository_owner_id": "294426707",
        "ref": REF, "event_name": "push", "runner_environment": "github-hosted",
        "workflow_ref": REPO + "/.github/workflows/train.yml@" + REF,
    }
    if not all(claims.get(k) == v for k, v in required.items()):
        raise ValueError("Untrusted workflow")
    if not all(k in claims for k in ("exp", "iat", "nbf")) or claims["workflow_sha"] != claims["sha"]:
        raise ValueError("Invalid identity")
    release = "{run_number}-{run_attempt}-{sha}".format(**claims)
    if not re.fullmatch(RELEASE, release):
        raise ValueError("Invalid version")
    return release


def unpack(payload, directory):
    # Never use extractall or honor archive permissions, paths or links.
    with zipfile.ZipFile(io.BytesIO(payload)) as archive:
        if len(archive.infolist()) > 256:
            raise ValueError("Too many files")
        size = 0
        for info in archive.infolist():
            name = info.filename
            if name != "index.html" and not re.fullmatch(ASSET, name):
                raise ValueError("Unexpected filename")
            size += info.file_size
            if (info.compress_type != zipfile.ZIP_STORED or size > MAX_BYTES or
                    not info.file_size or info.file_size != info.compress_size):
                raise ValueError("Invalid size or compression")
            with (directory / name).open("xb") as target:
                target.write(archive.read(info))
    html = (directory / "index.html").read_text("utf-8")
    assets = re.findall(r'["\']/train/(assets/[^"\']+)["\']', html)
    if not any(path.endswith(".js") for path in assets):
        raise ValueError("Missing entry module")
    if not all(re.fullmatch(ASSET, p) and (directory / p).is_file() for p in assets):
        raise ValueError("Missing assets")


def version(path):
    number, attempt, _ = path.name.split("-")
    return int(number), int(attempt)


def publish(root, release, payload, digest):
    import fcntl
    with (root / "publish.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        releases = root / "releases"
        releases.mkdir(exist_ok=True)
        previous = sorted((p for p in releases.iterdir() if re.fullmatch(RELEASE, p.name)),
                          key=version, reverse=True)
        dest = releases / release
        if previous and version(dest) <= version(previous[0]):
            raise ValueError("Replay or outdated build")

        # Stage alongside prior timestamped releases on the same filesystem.
        with tempfile.TemporaryDirectory(dir=str(root)) as staging:
            stage = Path(staging) / release
            stage.mkdir()
            (stage / "assets").mkdir()
            unpack(payload, stage)
            metadata = {"sha": release.split("-")[-1], "sha256": digest, "release": release,
                        "published": datetime.utcnow().isoformat() + "Z"}
            (stage / "version.json").write_text(json.dumps(metadata) + "\n", "utf-8")
            link = Path(staging) / "next"
            link.symlink_to("releases/" + release)
            stage.rename(dest)
            link.replace(root / "current")
        for old in previous[4:]:
            shutil.rmtree(str(old))


def main():
    signal.alarm(180)
    os.umask(0o022)
    if os.environ.get("SSH_ORIGINAL_COMMAND") != "publish":
        raise ValueError("Only train uploads are allowed")
    token = sys.stdin.buffer.readline(8192).decode("ascii").strip()
    payload = sys.stdin.buffer.read(MAX_BYTES + 1)
    if not payload or len(payload) > MAX_BYTES:
        raise ValueError("Invalid upload size")
    digest = hashlib.sha256(payload).hexdigest()
    release = verify(token, digest)
    publish(ROOT, release, payload, digest)
    print("Published train", release, digest)


if __name__ == "__main__":
    main()
