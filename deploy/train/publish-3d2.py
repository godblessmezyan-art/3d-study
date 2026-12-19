"""Run with python3 -IB publish-3d2.py DIST.tar.gz SHA256 [SOURCE_SHA] on the gateway host."""
import hashlib
import io
import json
import os
from datetime import datetime, timezone
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile

GATEWAY = "1Panel-openresty-pE0N"
HOME = Path("/opt/1panel/apps/openresty/openresty")
CONF = HOME / "conf/conf.d/wxhappylife.conf"
ROOT = HOME / "www/train-3D-2"
BACKUPS = Path("/opt/digital-study-backups")
LIMIT = 32 * 1024 * 1024
ASSET = r"assets/[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:js|css|svg|webp|png|jpg|avif|woff2|glb|ogg|mp3)"
PAIR = re.compile(
    rb"(?m)^[ \t]*location\s+=\s+/train-3D\s*\{[^{}]*\}\s+"
    rb"location\s+\^~\s+/train-3D/\s*\{[^{}]*\}"
)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def routes(original):
    pair, = PAIR.finditer(original)
    block = pair.group()
    if b"return 302 /train-3D/;" not in block or b"alias /www/train-3D/current/;" not in block:
        raise ValueError("Unexpected /train-3D configuration")
    addition = block.replace(b"/train-3D", b"/train-3D-2")
    if b"/train-3D-2" in original:
        if original.count(addition) != 1 or b"/train-3D-2" in original.replace(addition, b""):
            raise ValueError("Conflicting /train-3D-2 configuration")
        return original
    return original[:pair.end()] + b"\n\n" + addition + original[pair.end():]


def unpack(payload, stage):
    (stage / "assets").mkdir()
    size = 0
    with tarfile.open(fileobj=io.BytesIO(payload), mode="r:gz") as archive:
        for i, entry in enumerate(archive):
            if i >= 256:
                raise ValueError("Too many archive members")
            name = re.sub(r"^(?:\./)?(?:dist-train/)?", "", entry.name)
            if entry.isdir() and name in (".", "dist-train", "assets"):
                continue
            size += entry.size
            if not entry.isfile() or entry.size <= 0 or size > LIMIT:
                raise ValueError("Invalid archive member")
            if name != "index.html" and not re.fullmatch(ASSET, name):
                raise ValueError("Unexpected static path")
            with archive.extractfile(entry) as src, (stage / name).open("xb") as dst:
                shutil.copyfileobj(src, dst)
    html = (stage / "index.html").read_text("utf-8")
    assets = re.findall(r"""["']/train-3D-2/(assets/[^"']+)["']""", html)
    if not any(p.endswith(".js") for p in assets) or not all(
            re.fullmatch(ASSET, p) and (stage / p).is_file() for p in assets):
        raise ValueError("Incorrect Vite base or missing assets")


def snapshot(target, config):
    files = {}
    if target is not None:
        if not re.fullmatch(r"releases/[a-zA-Z0-9_-]+", target):
            raise ValueError("Unexpected release path")
        dest = ROOT / target
        if dest.is_symlink() or not (dest / "index.html").is_file():
            raise ValueError("Invalid prior release")
        for path in sorted(dest.rglob("*")):
            if path.is_symlink():
                raise ValueError("Unexpected symlink in release")
            if path.is_file():
                files[str(path.relative_to(dest))] = digest(path.read_bytes())
    return {"target": target, "config_sha256": digest(config), "files_sha256": files}


def current():
    link = ROOT / "current"
    if link.exists() and not link.is_symlink():
        raise ValueError("current must be a symlink")
    return os.readlink(link) if link.is_symlink() else None


def point(target):
    link = ROOT / "current"
    if target is None:
        link.unlink()
        return
    with tempfile.TemporaryDirectory(dir=str(ROOT)) as tmp:
        new = Path(tmp) / "next"
        new.symlink_to(target, target_is_directory=True)
        owner = (ROOT / target).stat()
        os.lchown(new, owner.st_uid, owner.st_gid)
        new.replace(link)


def install(config, expected):
    if CONF.read_bytes() != expected:
        raise ValueError("Configuration changed during deployment")
    if config == expected:
        return
    with tempfile.TemporaryDirectory(dir=str(CONF.parent)) as tmp:
        new = Path(tmp) / "next"
        new.write_bytes(config)
        owner = CONF.stat()
        os.chown(new, owner.st_uid, owner.st_gid)
        shutil.copystat(CONF, new)
        new.replace(CONF)


def nginx(*args):
    subprocess.run(["docker", "exec", GATEWAY, "nginx", *args], check=True)


def activate(before, after, config):
    original = CONF.read_bytes()
    if snapshot(current(), original) != before or snapshot(after["target"], config) != after:
        raise ValueError("Release or configuration has changed; review before switching")
    point(after["target"])
    installed = False
    try:
        install(config, original)
        installed = True
        nginx("-t")
        nginx("-s", "reload")
    except BaseException:
        if current() == after["target"]:
            point(before["target"])
        if installed:
            install(original, config)
            nginx("-t")
            nginx("-s", "reload")
        raise


def publish(image, archive, expected, source=None):
    with open(archive, "rb") as bundle:
        payload = bundle.read(LIMIT + 1)
    if len(payload) > LIMIT or digest(payload) != expected.lower():
        raise ValueError("Bundle too large or wrong SHA-256")
    if source and not re.fullmatch("[a-fA-F0-9]{40}|[a-fA-F0-9]{64}", source):
        raise ValueError("Invalid source hash")
    original = CONF.read_bytes()
    updated = routes(original)
    before = snapshot(current(), original)
    if (updated == original) != bool(before["target"]):
        raise ValueError("Existing route and current link disagree")
    now = datetime.now(timezone.utc)
    stamp = now.strftime("%Y%m%d-%H%M%S-%f")
    target = "releases/" + stamp
    backup = BACKUPS / ("train-3D-2-" + stamp)
    backup.mkdir(mode=0o700)
    (backup / "original.conf").write_bytes(original)
    shutil.copyfile(__file__, backup / "rollback.py")
    print("Backup:", backup, flush=True)
    (ROOT / "releases").mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=str(ROOT)) as tmp:
        stage = Path(tmp) / stamp
        stage.mkdir()
        unpack(payload, stage)
        version = {"release": stamp, "published": now.isoformat(), "sha256": digest(payload),
                   "branch": "codex/skybound", "source_sha": source}
        (stage / "version.json").write_text(json.dumps(version) + "\n", "utf-8")
        stage.rename(ROOT / target)
    after = snapshot(target, updated)
    record = {"image": image, "version": version, "before": before, "after": after}
    (backup / "manifest.json").write_text(json.dumps(record, indent=2) + "\n", "utf-8")
    activate(before, after, updated)
    print("Published", json.dumps(version))
    print("Rollback: python3 -IB", backup / "rollback.py", "--rollback")


def main():
    import fcntl
    os.umask(0o022)
    with (BACKUPS / ".train-3D-2.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if any(p.is_symlink() for p in (ROOT, ROOT / "releases", CONF)):
            raise ValueError("Unexpected symlink")
        image = subprocess.check_output(["docker", "inspect", "-f", "{{.Image}}", GATEWAY]).decode().strip()
        nginx("-t")
        if sys.argv[1:] == ["--rollback"]:
            backup = Path(__file__).resolve().parent
            if backup.parent != BACKUPS:
                raise ValueError("Run rollback.py from its timestamped backup")
            record = json.loads((backup / "manifest.json").read_text("utf-8"))
            if record["image"] != image:
                raise ValueError("Gateway image changed")
            activate(record["after"], record["before"], (backup / "original.conf").read_bytes())
            print("Restored", record["before"]["target"])
        else:
            publish(image, *sys.argv[1:])


if __name__ == "__main__":
    main()

