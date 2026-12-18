"""Optional, project-local Blender MCP server (stdio, Python mcp 1.x).

Set BLENDER_BIN to the Blender executable. Only the two versioned recipes
are callable. No network listener, arbitrary Python, or open Blender session.
"""
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory

from mcp.server.fastmcp import FastMCP

ROOT = Path(__file__).resolve().parents[1]
KIT = ROOT / 'apps/web/train'
STUDIO = ROOT / '.tmp' / 'skybound-studio'
mcp = FastMCP('Skybound Blender')


@mcp.tool()
def bake_sunfalcon(preview: bool = True) -> dict:
    """Rebuild the joint-local runtime mesh, editable blend, and optional composition preview."""
    return _bake('falcon', 'sunfalcon', KIT / 'wildlife/sunfalcon.js', preview)


@mcp.tool()
def bake_loggia(preview: bool = True) -> dict:
    """Bake the walk-through market arch modules, editable blend and optional preview."""
    return _bake('loggia', 'loggia', KIT / 'heritage/loggia-mesh.js', preview)


def _bake(source: str, model: str, mesh: Path, preview: bool) -> dict:
    executable = os.environ.get('BLENDER_BIN') or shutil.which('blender')
    if not executable:
        raise RuntimeError('Provide BLENDER_BIN or add Blender to PATH.')
    STUDIO.mkdir(parents=True, exist_ok=True)
    recipe = ROOT / 'scripts' / f'bake-skybound-{source}.py'
    with TemporaryDirectory(dir=STUDIO) as stage:
        stage = Path(stage)
        files = [f'{model}.blend']
        if preview:
            files.append(f'{model}.png')
        # Blender must not inherit the stdio server's MCP input pipe on Windows.
        result = subprocess.run([
            executable, '--background', '--factory-startup', '--python-exit-code', '1',
            '--python', str(recipe), '--', *(str(stage / f) for f in files)
        ], cwd=ROOT, stdin=subprocess.DEVNULL, capture_output=True, timeout=150)
        if result.returncode:
            raise RuntimeError((result.stdout + result.stderr).decode(errors='replace')[-1200:])
        for name in files:
            (stage / name).replace(STUDIO / name)
    return {'asset': str(mesh), 'sha256': hashlib.sha256(mesh.read_bytes()).hexdigest(),
            'studio': [str(STUDIO / f) for f in files]}


if __name__ == '__main__':
    mcp.run(transport='stdio')
